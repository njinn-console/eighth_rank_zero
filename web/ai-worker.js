importScripts('engine.js');
self.onmessage=e=>{const {state,depth,id}=e.data;self.postMessage({id,move:ChessEngine.choose_move(state,depth)})};
