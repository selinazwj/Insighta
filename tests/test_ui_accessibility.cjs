const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('consent dialog traps keyboard focus and Escape restores its trigger', () => {
  const template=fs.readFileSync('app/templates/register.html','utf8');
  const start=template.indexOf('  let consentReturnFocus');
  const end=template.indexOf('  // If server returns an error',start);
  const document={activeElement:null,body:{style:{overflow:''},children:[]}};
  const focusable=()=>({focus(){document.activeElement=this;}});
  const trigger=focusable(), first=focusable(), last=focusable();
  const dialog={...focusable(),querySelectorAll(){return [first,last];}};
  const backdrop={tagName:'DIV',style:{display:'none'},querySelector(){return dialog;},addEventListener(type,handler){this[type]=handler;}};
  const background={tagName:'MAIN',inert:false};
  document.body.children=[backdrop,background];
  document.getElementById=()=>backdrop;
  document.activeElement=trigger;
  const context=vm.createContext({document});
  vm.runInContext(template.slice(start,end),context);
  context.openConsent();
  assert.equal(document.activeElement,dialog);
  assert.equal(background.inert,true);
  let prevented=false;
  backdrop.keydown({key:'Tab',shiftKey:true,preventDefault(){prevented=true;}});
  assert.equal(document.activeElement,last);assert.equal(prevented,true);
  backdrop.keydown({key:'Tab',shiftKey:false,preventDefault(){}});
  assert.equal(document.activeElement,first);
  backdrop.keydown({key:'Escape',preventDefault(){}});
  assert.equal(document.activeElement,trigger);
  assert.equal(background.inert,false);
  assert.equal(backdrop.style.display,'none');
  assert.equal(document.body.style.overflow,'');
});

test('study filters support arrow keys, selection state and a single tab stop', () => {
  const template=fs.readFileSync('app/templates/participant_my_studies.html','utf8');
  const document={activeElement:null};const elements=new Map();
  const get=id=>{
    if(!elements.has(id)) elements.set(id,{id,attributes:{},classList:{toggle(){},remove(){},add(){}},
      setAttribute(name,value){this.attributes[name]=value;},focus(){document.activeElement=this;}});
    return elements.get(id);
  };
  const tabs=['all','completed','inprogress','skipped'].map(name=>get('tab-'+name));
  const list={querySelectorAll(){return tabs;},addEventListener(type,handler){this[type]=handler;}};
  document.querySelector=()=>list;document.querySelectorAll=()=>tabs;document.getElementById=get;
  const context=vm.createContext({document});
  const script=template.match(/<script>([\s\S]*?)<\/script>/)[1].replace('{{ surveys | tojson | safe }}','[]');
  vm.runInContext(script,context);
  tabs[0].focus();
  list.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(document.activeElement,tabs[1]);
  assert.equal(tabs[1].attributes['aria-selected'],'true');
  assert.deepEqual(tabs.map(t=>t.tabIndex),[-1,0,-1,-1]);
  assert.equal(get('studyList').attributes['aria-labelledby'],'tab-completed');
  list.keydown({key:'End',preventDefault(){}});
  assert.equal(document.activeElement,tabs[3]);
  list.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(document.activeElement,tabs[0]);
});
