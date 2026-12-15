const fs=require('fs'),path=require('path'),solc=require('solc');
const files=['ZarontSentinels.sol','SentinelRenderer.sol'];
const sources={}; for(const f of files) sources[f]={content:fs.readFileSync(path.join(__dirname,'..','contracts',f),'utf8')};
const input={language:'Solidity',sources,
 settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris',viaIR:true,
 outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input)));
let bad=false;
for(const e of out.errors||[]){console.log(e.severity.toUpperCase(),e.formattedMessage); if(e.severity==='error')bad=true;}
if(bad)process.exit(1);
fs.mkdirSync(path.join(__dirname,'..','build'),{recursive:true});
for(const f of files){
  const name=f.replace('.sol',''), c=out.contracts[f][name];
  const deployed=(c.evm.deployedBytecode.object.length-2)/2;
  fs.writeFileSync(path.join(__dirname,'..','build',name+'.json'),
    JSON.stringify({abi:c.abi,bytecode:c.evm.bytecode.object,deployedBytecode:c.evm.deployedBytecode.object},null,2));
  console.log(name,'deployed bytecode:',deployed,'bytes (limit 24576, headroom',24576-deployed,')');
  if(deployed>24576){console.error(name,'EXCEEDS SIZE LIMIT');process.exit(1);}
}
console.log('compiled OK');
