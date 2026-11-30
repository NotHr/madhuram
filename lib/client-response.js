// A tunnel or reverse proxy can return an HTML error page even for API URLs.
export async function checkedResponse(response, path, binary=false){
 const type=(response.headers.get('content-type')||'').toLowerCase();
 const status=`HTTP ${response.status}`;
 if(!type.includes('application/json') && !(binary && response.ok && (type.startsWith('audio/')||type.startsWith('application/octet-stream')))){
  console.warn('[Anuragam API] Unexpected response',path.split('?')[0],status,type);
  throw Error(`The server or tunnel returned an unexpected page (${status}). Refresh the app and retry. If this persists, check the tunnel URL.`);
 }
 if(!response.ok){const data=await response.json().catch(()=>null);throw Error(data?.error||`Request failed (${status}). Please retry.`)}
 return response;
}
