import { archiveRequest } from '../../../../lib/server-api';
import { localArchive } from '../../../../lib/local-db';
export const runtime='nodejs';
export const dynamic='force-dynamic';

async function handle(request, context) {
  return archiveRequest(request, await context.params, localArchive(), process.env);
}
export {handle as GET,handle as POST};
