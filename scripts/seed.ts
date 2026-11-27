import registry from '../sources/registry.json';
import {db,checked} from '../src/lib/db';
const client=db();
for(const {id,enabled,...config} of registry) checked(await client.from('sources').upsert({id,enabled,config}));
console.log('Registry saved. Monitoring remains paused until explicitly resumed.');
