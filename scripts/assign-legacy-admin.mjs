// Offline operator migration. Possession of an old invite is NOT proof of ownership.
import {DatabaseSync} from 'node:sqlite';
import {homedir} from 'node:os';
import {join} from 'node:path';
const db=new DatabaseSync(process.env.HEARTH_DB||join(homedir(),'.hearth-spaces.sqlite3'));
const [id,handle]=process.argv.slice(2);
if(!id){console.table(db.prepare('SELECT rowid AS id,name FROM spaces WHERE NOT EXISTS (SELECT 1 FROM seats WHERE seats.token=spaces.token)').all());process.exit(0)}
if(!handle||!db.prepare('SELECT 1 FROM users WHERE handle=?').get(handle))throw Error('Register the verified owner first. Usage: node scripts/assign-legacy-admin.mjs SPACE_ROWID USERNAME');
const result=db.prepare('INSERT INTO seats(token,handle,admin) SELECT token,?,1 FROM spaces WHERE rowid=? AND NOT EXISTS (SELECT 1 FROM seats WHERE seats.token=spaces.token)').run(handle,id);if(!result.changes)throw Error('Not an unassigned legacy space.');console.log('Admin assigned.');
