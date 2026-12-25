import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function createDB(path=':memory:'){
  const sqlite=new DatabaseSync(path);
  sqlite.exec('PRAGMA foreign_keys=ON;');
  sqlite.exec(readFileSync(new URL('./drizzle/0000_network.sql', import.meta.url),'utf8'));
  function stmt(sql,params=[]){return {bind(...values){return stmt(sql,values)},first(){return sqlite.prepare(sql).get(...params)||null},all(){return {results:sqlite.prepare(sql).all(...params)}},run(){const res=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(res.changes)}}}}}
  return {prepare:stmt,batch(statements){sqlite.exec('BEGIN');try{const results=statements.map(s=>s.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}},close(){sqlite.close()}};
}
