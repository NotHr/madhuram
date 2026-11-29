'use client';
import {useEffect,useRef} from 'react';
import {startArchive} from '../lib/archive';
export default function FamilySpace(){
 const started=useRef(false);
 useEffect(()=>{if(!started.current){started.current=true;startArchive()}},[]);
 return <><aside className="sidebar"><div className="brand"><span className="seal">✥</span> Madhuram</div><p className="brand-caption">THE FAMILY VOICE ARCHIVE</p><div className="space-label">FAMILY SPACES</div><nav id="rooms" aria-label="Family spaces"/><button className="btn" id="new">＋ Create or join</button></aside><main><header><strong>Madhuram <i>/</i> Family archive</strong><span>Invite-only space</span></header><section id="room"/><div role="status" className="notice" id="msg" hidden/></main><dialog id="editor"><form method="dialog"><button className="close" aria-label="Close">×</button></form><div id="edit"/></dialog></>
}
