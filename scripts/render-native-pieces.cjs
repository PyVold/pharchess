// Rasterize the actual website piece components for native Canvas, without redesigning them.
const fs=require('fs'),path=require('path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
require.extensions['.tsx']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {Piece}=require('../components/chess-pieces.tsx');fs.mkdirSync('/tmp/phar-native-pieces',{recursive:true});
for(const color of ['w','b'])for(const type of 'kqrbnp'){
 const html=renderToStaticMarkup(React.createElement(Piece,{color,type}));
 for(const [style,clazz] of [['egyptian','piece-egyptian'],['classic','piece-classic'],['engraved','piece-engraving'],['ramesside','piece-dynastic dynasty-ramesside'],['amarna','piece-dynastic dynasty-amarna'],['theban','piece-dynastic dynasty-theban']]){
  const svg=html.match(new RegExp('<svg class="'+clazz+'[^"\u0022]*"[\\s\\S]*?</svg>'))?.[0];
  if(!svg)throw Error(style+' missing');
  const fixed=svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace(/href="\/(pieces\/[^"\u0022]+)"/g,(_,file)=>'href="file://'+path.resolve('public',file)+'"');
  fs.writeFileSync('/tmp/phar-native-pieces/'+style+'_'+color+'_'+type+'.svg',fixed);
 }
}
