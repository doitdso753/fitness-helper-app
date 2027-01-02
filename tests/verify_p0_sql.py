"""Standard-library smoke tests for P0 initial migration (not app integration tests)."""
import sqlite3
import unittest
import json
from pathlib import Path
from uuid import uuid4

SQL = (Path(__file__).resolve().parents[1] / 'apps/mobile/src/database/migrations/001_initial_p0.sql').read_text()
NOW = '2026-12-13T00:00:00.000Z'
NOTIFY = json.dumps(dict(soundEnabled=True, vibrationEnabled=True, voiceEnabled=False, notificationVolumePercent=100, preAlertSeconds=0))
BASE = dict(work_mode='OFF', work_duration_ms=None, rest_enabled=1, rest_duration_ms=90000, target_count=None, final_rest_enabled=0, notification_settings_json=NOTIFY)
WORK = dict(BASE, work_mode='COUNTDOWN', work_duration_ms=45000, target_count=4, final_rest_enabled=1)

def uid(): return str(uuid4())

class P0SchemaTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute('PRAGMA foreign_keys=ON')
        # executescript does not preserve an already open transaction: explicit BEGIN in test script.
        self.db.executescript('BEGIN;\n'+SQL+'\nPRAGMA user_version=1;\nCOMMIT;')
        self.insert('app_settings', dict(BASE, singleton=1))
        self.db.commit()

    def tearDown(self): self.db.close()

    def insert(self, table, data):
        row = dict(created_at=NOW, updated_at=NOW)
        if table not in ('session_events', 'notification_jobs'):
            row['uuid'] = uid()
        if table == 'session_events': row.pop('updated_at')
        row.update(data)
        cursor = self.db.execute(f"INSERT INTO {table} ({','.join(row)}) VALUES ({','.join('?' for _ in row)})", tuple(row.values()))
        return cursor.lastrowid

    def preset(self, **kwargs):
        count = self.db.execute('SELECT count(*) FROM timer_presets WHERE deleted_at IS NULL').fetchone()[0]
        values = dict(BASE, name='휴식', sort_order=count + 1)
        values.update(kwargs)
        return self.insert('timer_presets', values)

    def session(self, config=BASE, **kwargs):
        is_work = config['work_mode']=='COUNTDOWN'
        phase = 'WORK' if is_work else 'REST'
        values = dict(config, status='ACTIVE', phase=phase,
            current_set=1 if is_work else None, current_interval_id=0, started_at=NOW,
            deadline_ms=90000, clock_wall_ms=0)
        values.update(kwargs)
        sid = self.insert('timer_sessions', values)
        iid = self.insert('timer_intervals', dict(session_id=sid, phase=phase,
            set_no=1 if is_work else None, attempt=1, status='RUNNING', planned_ms=config['work_duration_ms'] if is_work else config['rest_duration_ms'], started_at=NOW))
        self.db.execute('UPDATE timer_sessions SET current_interval_id=? WHERE id=?', (iid, sid))
        return sid,iid

    def test_m1_05_timer_modes(self):
        # TC-M1-05-01 동일한 설정을 세 테이블에서 각각 독립적으로 검증
        for work in (False, True):
            for rest in (False, True):
                config = dict(WORK if work else BASE, rest_enabled=int(rest),
                              rest_duration_ms=60000 if rest else None,
                              final_rest_enabled=int(work and rest))
                for table in ('app_settings', 'timer_presets', 'timer_sessions'):
                    with self.subTest(table=table, work=work, rest=rest):
                        self.db.execute('BEGIN')
                        try:
                            def write():
                                if table == 'app_settings':
                                    fields = ','.join(key + '=?' for key in config)
                                    self.db.execute(f'UPDATE app_settings SET {fields} WHERE singleton=1',
                                                    tuple(config.values()))
                                elif table == 'timer_presets':
                                    self.preset(**config)
                                else:
                                    self.session(config, deadline_ms=45000 if work else 60000)

                            if not (work or rest):
                                before = self.db.total_changes
                                with self.assertRaisesRegex(sqlite3.IntegrityError, 'CHECK constraint failed'):
                                    write()
                                self.assertEqual(self.db.total_changes, before)
                                continue
                            write()
                            row = self.db.execute(f"SELECT {','.join(config)} FROM {table}").fetchone()
                            self.assertEqual(row, tuple(config.values()))
                            if table == 'timer_sessions':
                                interval = self.db.execute('SELECT phase,planned_ms FROM timer_intervals').fetchall()
                                self.assertEqual(interval, [('WORK', 45000)] if work else [('REST', 60000)])
                        finally:
                            self.db.rollback()

    def test_audit_columns(self):
        # 이벤트 본문은 변경하지 않고 전체 초기화 시 삭제 시각만 기록
        created = {'created_at': ('TEXT', 1)}
        mutable = {**created, 'updated_at': ('TEXT', 1)}
        soft_delete = {**mutable, 'deleted_at': ('TEXT', 0)}
        for table, expected in {
            'app_settings': soft_delete,
            'timer_presets': soft_delete,
            'timer_sessions': soft_delete,
            'timer_intervals': soft_delete,
            'session_events': {**created, 'deleted_at': ('TEXT', 0)},
            'notification_jobs': soft_delete,
        }.items():
            with self.subTest(table=table):
                columns = self.db.execute('SELECT name, type, "notnull" FROM pragma_table_info(?)', (table,))
                actual = {name: (kind, required) for name, kind, required in columns if name in soft_delete}
                self.assertEqual(actual, expected)

    def test_soft_reset(self):
        pid = self.preset()
        sid, iid = self.session(preset_id=pid)
        self.insert('session_events', dict(session_id=sid, interval_id=iid, command_id=uid(),
            command_type='START_SESSION', payload_hash='0'*64, effective_at_ms=0, payload_json='{}', result_json='{}'))
        self.insert('notification_jobs', dict(session_id=sid, logical_key='end', generation=0,
            kind='REST_END', fire_at_ms=90000, desired='CANCEL', state='CANCELLED'))
        self.db.execute("UPDATE timer_intervals SET status='CANCELLED',ended_at=?", (NOW,))
        self.db.execute("UPDATE timer_sessions SET status='DISCARDED',completed_at=?,current_interval_id=NULL,deadline_ms=NULL", (NOW,))
        self.db.commit()
        tables = ('session_events','notification_jobs','timer_intervals','timer_sessions','timer_presets','app_settings')
        for table in tables:
            with self.assertRaisesRegex(sqlite3.IntegrityError, 'DB_SOFT_DELETE_REQUIRED'):
                self.db.execute(f'DELETE FROM {table}')
            update = 'deleted_at=?' if table == 'session_events' else 'deleted_at=?1,updated_at=?1'
            self.db.execute(f'UPDATE {table} SET {update} WHERE deleted_at IS NULL', (NOW,))
            self.assertEqual(self.db.execute(f'SELECT count(*),count(deleted_at) FROM {table}').fetchone(), (1,1))
        self.insert('app_settings', BASE)
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert('app_settings', BASE)
        self.db.commit()
        self.assertEqual(self.db.execute('SELECT count(*) FROM app_settings WHERE deleted_at IS NULL').fetchone()[0], 1)
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_schema_and_seed(self):
        self.assertEqual(self.db.execute('PRAGMA user_version').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT work_mode,target_count,rest_duration_ms FROM app_settings').fetchone(),('OFF',None,90000))
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_presets').fetchone()[0],0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0],6)
        self.assertEqual(self.db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_integer_keys_and_unique_uuid(self):
        for (table,) in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'"):
            columns = {name: (kind, required, pk) for _, name, kind, required, _, pk
                       in self.db.execute('SELECT * FROM pragma_table_info(?)', (table,))}
            self.assertEqual(columns['id'], ('INTEGER', 0, 1))
            if table in ('app_settings', 'timer_presets', 'timer_sessions', 'timer_intervals'):
                self.assertEqual(columns['uuid'], ('TEXT', 1, 0))
            else:
                self.assertNotIn('uuid', columns)
            for fk, in self.db.execute('SELECT "from" FROM pragma_foreign_key_list(?)', (table,)):
                self.assertEqual(columns[fk][0], 'INTEGER')
        key = uid()
        pid = self.preset(uuid=key)
        self.assertIsInstance(pid, int)
        self.db.execute('UPDATE timer_presets SET deleted_at=? WHERE id=?', (NOW, pid))
        with self.assertRaises(sqlite3.IntegrityError):
            self.preset(uuid=key)
        with self.assertRaises(sqlite3.IntegrityError):
            self.preset(uuid=None)

    def test_preset_order_starts_at_one(self):
        for invalid in (-1, 0, 1.5):
            with self.subTest(order=invalid), self.assertRaises(sqlite3.IntegrityError):
                self.preset(sort_order=invalid)
        self.preset(sort_order=2)
        self.preset(sort_order=1)
        rows = self.db.execute('SELECT sort_order FROM timer_presets ORDER BY sort_order, id')
        self.assertEqual(rows.fetchall(), [(1,), (2,)])

    def test_valid_presets(self):
        self.preset()
        for count in (1,4,100):
            self.preset(**dict(WORK,target_count=count))
            self.preset(**dict(WORK,target_count=count,final_rest_enabled=0))
            self.preset(**dict(WORK,target_count=count,rest_enabled=0,rest_duration_ms=None,final_rest_enabled=0))
        self.db.commit()
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_presets').fetchone()[0],10)

    def test_invalid_presets(self):
        invalid = [dict(BASE,target_count=1),dict(BASE,final_rest_enabled=1),dict(BASE,rest_enabled=0,rest_duration_ms=None),dict(BASE,work_duration_ms=45000),dict(BASE,rest_duration_ms=None),dict(BASE,rest_duration_ms=1500),dict(BASE,rest_duration_ms=0),dict(BASE,rest_duration_ms=86401000),dict(BASE,notification_settings_json='not json'),dict(WORK,target_count=None),dict(WORK,target_count=0),dict(WORK,target_count=101),dict(WORK,target_count=1.5),dict(WORK,work_duration_ms=None),dict(WORK,rest_enabled=0,rest_duration_ms=None),dict(WORK,rest_enabled=0,rest_duration_ms=90000,final_rest_enabled=0)]
        for config in invalid:
            with self.subTest(config=config):
                with self.assertRaises(sqlite3.IntegrityError): self.preset(**config)

    def test_single_active_and_interval(self):
        sid,iid=self.session(); self.db.commit()
        with self.assertRaises(sqlite3.IntegrityError): self.session(WORK)
        self.db.rollback()
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert('timer_intervals',dict(session_id=sid,set_no=None,phase='REST',attempt=2,status='RUNNING',planned_ms=90000,started_at=NOW))
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_sessions').fetchone()[0],1)
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_deferred_fk_rollback(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert('timer_sessions',dict(BASE,status='ACTIVE',phase='REST',current_set=None,current_interval_id=999,started_at=NOW,deadline_ms=90000,clock_wall_ms=0))
            self.db.commit()
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_sessions').fetchone()[0],0)

    def test_rest_extension(self):
        _, iid = self.session()
        def extend(value):
            self.db.execute('UPDATE timer_intervals SET extended_ms=? WHERE id=?', (value, iid))
        def elapsed(value):
            self.db.execute('UPDATE timer_intervals SET elapsed_ms=? WHERE id=?', (value, iid))
        self.assertEqual(self.db.execute('SELECT extended_ms FROM timer_intervals').fetchone(), (0,))
        for value in (-1000, 1500, 1000.5, None):
            with self.subTest(value=value), self.assertRaises(sqlite3.IntegrityError):
                extend(value)
        extend(30000)
        elapsed(100000)
        extend(60000)
        with self.assertRaises(sqlite3.IntegrityError):
            elapsed(150001)
        elapsed(150000)
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'DB_INVALID_REST_EXTENSION'):
            extend(90000)
        self.db.execute("UPDATE timer_intervals SET status='ELAPSED', ended_at=?", (NOW,))
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'DB_INVALID_REST_EXTENSION'):
            extend(90000)
        self.assertEqual(self.db.execute('SELECT planned_ms,extended_ms,elapsed_ms FROM timer_intervals').fetchone(),
                         (90000, 60000, 150000))

    def test_extension_requires_running_rest(self):
        self.session(WORK)
        for phase, status in [('WORK','RUNNING'), ('PREP','RUNNING'), ('REST','PAUSED')]:
            self.db.execute('UPDATE timer_intervals SET phase=?,status=?', (phase, status))
            with self.subTest(phase=phase, status=status), self.assertRaises(sqlite3.IntegrityError):
                self.db.execute('UPDATE timer_intervals SET extended_ms=1000')

    def test_transition_and_receipt(self):
        sid,iid=self.session(WORK); self.db.commit()
        cid=uid()
        self.db.execute("UPDATE timer_intervals SET status='ELAPSED',elapsed_ms=45000,ended_at=? WHERE id=?",(NOW,iid))
        rid=self.insert('timer_intervals',dict(session_id=sid,set_no=1,phase='REST',attempt=1,status='RUNNING',planned_ms=90000,started_at=NOW))
        self.db.execute("UPDATE timer_sessions SET phase='REST',current_interval_id=?,elapsed_count=1,revision=1,deadline_ms=135000 WHERE id=?",(rid,sid))
        event=dict(session_id=sid,interval_id=iid,command_id=cid,command_type='WORK_DEADLINE',payload_hash='0'*64,session_revision=1,effective_at_ms=45000,payload_json='{}',result_json='{}')
        self.insert('session_events',event)
        self.db.commit()
        with self.assertRaises(sqlite3.IntegrityError): self.insert('session_events',event)
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT phase,confirmed_count,elapsed_count,revision FROM timer_sessions').fetchone(),('REST',0,1,1))
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_snapshot_soft_delete_and_job(self):
        pid=self.preset(); sid,iid=self.session(preset_id=pid,preset_name_snapshot='휴식'); self.db.commit()
        self.db.execute('UPDATE timer_presets SET deleted_at=?,updated_at=?,revision=revision+1 WHERE id=? AND deleted_at IS NULL',(NOW,NOW,pid))
        job=dict(session_id=sid,logical_key='none/REST/end',generation=0,kind='REST_END',fire_at_ms=90000,desired='SCHEDULE',state='PENDING')
        self.insert('notification_jobs',job); self.db.commit()
        self.assertEqual(self.db.execute('SELECT rest_duration_ms FROM timer_sessions').fetchone()[0],90000)
        with self.assertRaises(sqlite3.IntegrityError): self.insert('notification_jobs',job)
        self.db.rollback()
        with self.assertRaises(sqlite3.IntegrityError): self.db.execute('DELETE FROM timer_presets WHERE id=?',(pid,))
        self.db.rollback()

    def test_pause_finish_and_new_session(self):
        sid,iid=self.session(); self.db.commit()
        self.db.execute("UPDATE timer_intervals SET status='PAUSED' WHERE id=?",(iid,))
        self.db.execute("UPDATE timer_sessions SET status='PAUSED',deadline_ms=NULL,remaining_ms=45000 WHERE id=?",(sid,)); self.db.commit()
        with self.assertRaises(sqlite3.IntegrityError): self.session()
        self.db.rollback()
        self.db.execute("UPDATE timer_intervals SET status='CANCELLED',ended_at=? WHERE id=?",(NOW,iid))
        self.db.execute("UPDATE timer_sessions SET status='COMPLETED',completed_at=?,remaining_ms=NULL,current_interval_id=NULL WHERE id=?",(NOW,sid)); self.db.commit()
        self.session(); self.db.commit()
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_sessions').fetchone()[0],2)

    def test_migration_failure_rolls_back(self):
        db=sqlite3.connect(':memory:')
        try:
            with self.assertRaises(sqlite3.OperationalError): db.executescript('BEGIN;\n'+SQL+'\nINVALID SQL;\nCOMMIT;')
            db.rollback()
            self.assertEqual(db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0],0)
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],0)
        finally: db.close()

if __name__=='__main__':
    print('SQLite', sqlite3.sqlite_version)
    unittest.main(verbosity=2)
