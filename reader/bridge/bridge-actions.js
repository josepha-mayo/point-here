import {defineExact} from '../site-actions.js';
import {peer} from '../peer.mjs';
export function registerActions(registry){registry.register(defineExact({availability:'bridge',callerOrigins:[new URL(peer).origin]}));}
