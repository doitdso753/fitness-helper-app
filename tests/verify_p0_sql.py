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
        row = dict(id=uid(), created_at=NOW, updated_at=NOW)
        if table == 'session_events': row.pop('updated_at')
        row.update(data)
        self.db.execute(f"INSERT INTO {table} ({','.join(row)}) VALUES ({','.join('?' for _ in row)})", tuple(row.values()))
        return row['id']

    def preset(self, **kwargs):
        values = dict(BASE, name='휴식', sort_order=0)
        values.update(kwargs)
        return self.insert('timer_presets', values)

    def session(self, config=BASE, **kwargs):
        sid, iid = uid(), uid()
        is_work = config['work_mode']=='COUNTDOWN'
        phase = 'WORK' if is_work else 'REST'
        values = dict(config, id=sid, status='ACTIVE', phase=phase,
            current_set=1 if is_work else None, current_interval_id=iid, started_at=NOW,
            deadline_ms=90000, clock_wall_ms=0)
        values.update(kwargs)
        self.insert('timer_sessions', values)
        self.insert('timer_intervals', dict(id=iid, session_id=sid, phase=phase,
            set_no=1 if is_work else None, attempt=1, status='RUNNING', planned_ms=config['work_duration_ms'] if is_work else config['rest_duration_ms'], started_at=NOW))
        return sid,iid

    def test_schema_and_seed(self):
        self.assertEqual(self.db.execute('PRAGMA user_version').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT work_mode,target_count,rest_duration_ms FROM app_settings').fetchone(),('OFF',None,90000))
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_presets').fetchone()[0],0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0],6)
        self.assertEqual(self.db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(),[])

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
            self.insert('timer_sessions',dict(BASE,status='ACTIVE',phase='REST',current_set=None,current_interval_id=uid(),started_at=NOW,deadline_ms=90000,clock_wall_ms=0))
            self.db.commit()
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT count(*) FROM timer_sessions').fetchone()[0],0)

    def test_transition_and_receipt(self):
        sid,iid=self.session(WORK); self.db.commit()
        rid=uid(); cid=uid()
        self.db.execute("UPDATE timer_intervals SET status='ELAPSED',elapsed_ms=45000,ended_at=? WHERE id=?",(NOW,iid))
        self.insert('timer_intervals',dict(id=rid,session_id=sid,set_no=1,phase='REST',attempt=1,status='RUNNING',planned_ms=90000,started_at=NOW))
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
        self.db.execute('UPDATE timer_presets SET deleted_at=?,rest_duration_ms=60000 WHERE id=?',(NOW,pid))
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
