// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Original composable silhouettes using the existing bounded drawing language.
export function semanticRecipe(id,brief,{index,seed,attempt=0}){
  const text=(id+' '+brief.description).toLowerCase();let hash=(seed^Math.imul(index,2654435761)^Math.imul(attempt+1,2246822519))>>>0;
  for(const char of text)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
  const family=brief.role==='other'&&text.includes('开花植物')?'flower':
    brief.role==='other'&&text.includes('磁力货场缆车')?'magnet':
    brief.role==='other'&&text.includes('运河船队运单')?'convoy':
    brief.role==='other'&&text.includes('星图暗房底片')?'plate':
    brief.role==='other'&&text.includes('云帆空投箱')?'airlift':
    brief.role==='other'&&text.includes('回流沙漏')?'hourglass':
    brief.role==='other'&&text.includes('双钟八音盒')?'duet':
    brief.role==='other'&&text.includes('双釉瓷窑')?'kiln':
    brief.role==='other'&&text.includes('回潮灯塔')?'lighthouse':
    brief.role==='other'&&text.includes('蜂蜜罐')?'honey':
    brief.role==='other'&&text.includes('种子匣')?'seeds':
    /prism|mirror|棱镜|折光|镜/.test(text)?'prism':/coil|energy|storage|线圈|储能|蓄能/.test(text)?'coil':
    /gate|seal|bridge|闸|封印|桥/.test(text)||brief.role==='bridge'?'gate':/chamber|cool|冷却|腔/.test(text)?'chamber':
    /valve|regulat|阀|稳压/.test(text)?'valve':/water|tank|reservoir|水|冷凝/.test(text)?'reservoir':'console';
  function parts(active){const body=active?'lime':'steel',light=active?'ivory':hash%2?'amber':'water';let out;
    if(family==='hourglass'){
      out=[['rect',9,5,42,6,body],['rect',9,46,42,6,body],
        ['rect',14,11,32,9,'water'],['rect',20,20,20,6,'water'],['rect',26,26,8,6,'ivory'],
        ['rect',20,32,20,6,'water'],['rect',14,38,32,8,'water'],
        ['rect',18,active?39:13,24,7,'amber'],['rect',24,active?33:20,12,6,'amber']];
    }
    else if(family==='prism')out=[['rect',24,6,12,6,body],['rect',18,12,24,8,body],['rect',12,20,36,12,body],['rect',18,32,24,8,body],['rect',24,40,12,8,body],['rect',26,18,8,16,light],...(active?[['rect',4,28,52,4,'ivory']]:[])];
    else if(family==='magnet'){
      // Suspended freight car with twin windows and a delivery beacon.
      out=[['rect',4,7,50,4,'steel'],['ellipse',25,4,10,10,light],['rect',27,12,6,10,body],
        ['rect',9,20,42,26,body],['rect',14,24,13,12,'shadow'],['rect',32,24,13,12,'shadow'],
        ['rect',12,40,36,4,active?'lime':'amber']];
      if(active)out.push(['rect',15,26,10,7,'water'],['rect',34,26,9,7,'ivory']);
    }
    else if(family==='convoy'){
      out=[['rect',7,34,46,7,body],['rect',12,41,36,5,body],['rect',6,50,48,3,'water'],
        ['rect',11,22,13,12,'water'],['rect',26,22,12,12,'amber'],['rect',40,9,3,25,'ivory'],
        ['rect',43,10,11,8,active?'lime':'steel']];
      if(active)out.push(['rect',11,12,13,8,'lime'],['rect',26,12,12,8,'ivory']);
    }
    else if(family==='plate'){
      out=[['rect',9,7,42,46,active?'ivory':'steel'],['rect',13,11,34,30,'shadow'],
        ['rect',17,45,24,4,active?'amber':'shadow']];
      if(active)out.push(['ellipse',17,27,6,6,'water'],['ellipse',35,27,8,8,'lime'],
        ['rect',23,17,14,4,'amber'],['rect',28,12,4,14,'ivory']);
      else out.push(['ellipse',18,14,24,24,'steel'],['ellipse',22,18,16,16,'shadow'],
        ['ellipse',25,19,6,6,light]);
    }
    else if(family==='airlift'){
      out=[['rect',16,32,28,21,'clay'],['rect',14,31,32,5,'amber'],['rect',27,32,6,21,light]];
      if(active)out.push(['rect',13,52,34,4,'steel'],['rect',12,13,5,19,'lime'],['rect',15,12,21,10,'lime']);
      else out.push(['ellipse',5,5,50,19,body],['rect',7,17,46,7,light],
        ['rect',15,22,3,10,'ivory'],['rect',42,22,3,10,'ivory'],['rect',28,6,4,17,'ivory']);
    }
    else if(family==='duet'){
      out=[['rect',8,27,44,24,'clay'],['rect',6,25,48,6,'amber'],['rect',24,34,12,9,body],
        ['rect',51,34,7,5,'ivory']];
      if(active)out.push(['ellipse',16,15,12,8,'water'],['rect',24,5,4,14,'water'],
        ['ellipse',32,13,12,8,'amber'],['rect',40,3,4,13,'amber'],['rect',24,3,20,5,'ivory']);
      else out.push(['rect',10,16,40,9,'clay'],['rect',18,12,24,4,'steel']);
    }
    else if(family==='kiln'){
      out=[['rect',21,5,18,9,'clay'],['rect',17,13,26,6,'clay'],['rect',11,19,38,31,'clay'],
        ['rect',15,23,30,23,'shadow'],['rect',8,47,44,5,'steel']];
      if(active)out.push(['ellipse',20,29,20,16,'ivory'],['rect',24,25,12,9,'ivory'],
        ['rect',22,25,16,4,'water'],['rect',20,34,20,4,'water']);
      else out.push(['rect',19,39,22,4,'clay'],['rect',21,33,5,6,'amber'],
        ['rect',28,27,5,12,'amber'],['rect',35,35,4,4,'amber']);
    }
    else if(family==='lighthouse'){
      out=[['rect',12,46,36,6,'steel'],['rect',18,32,24,14,'ivory'],['rect',21,20,18,14,'ivory'],
        ['rect',18,32,24,5,'clay'],['rect',18,17,24,6,'steel'],['rect',21,8,18,10,active?'amber':'shadow'],
        ['rect',18,5,24,4,'clay'],['rect',26,39,8,7,'shadow']];
      if(active)out.push(['rect',3,11,52,4,'ivory']);
    }
    else if(family==='honey'){
      const level=active?20+(hash%5):44;
      out=[['ellipse',9,12,42,39,body],['rect',15,10,30,12,body],['ellipse',13,16,34,31,'shadow'],
        ['rect',16,level,28,47-level,'amber'],['ellipse',16,level-3,28,7,'amber'],
        ['rect',14,7,32,6,active?'clay':'steel'],['rect',20,19,4,12,'ivory']];
    }else if(family==='seeds'){
      out=[['rect',6,20,48,28,'clay'],['rect',10,24,40,20,'shadow'],
        ['rect',6,active?14:5,48,9,body],['rect',25,active?17:8,10,8,'amber']];
      if(active)for(let i=0;i<3;i++)out.push(['ellipse',13+12*i,27+((hash>>>(i*3))%5),9,12,i===1?'lime':'amber']);
    }else if(family==='flower'){
      const size=12+hash%4;
      out=[['rect',27,18,5,27,'lime'],['ellipse',12,28,17,10,'lime'],['ellipse',30,32,16,9,'lime'],['rect',16,41,27,12,'clay']];
      if(active)out.push(['ellipse',22,2,size,18,'water'],['ellipse',22,15,size,17,'water'],
        ['ellipse',10,10,20,size,'amber'],['ellipse',29,10,20,size,'amber'],['ellipse',24,12,11,11,'ivory']);
      else out.push(['ellipse',21,10,17,18,'steel'],['ellipse',25,12,8,9,light]);
    }
    else if(family==='coil')out=[['rect',10,44,40,6,body],['rect',24,10,12,34,'shadow'],...Array.from({length:4},(_,i)=>['ellipse',12,9+i*8,36,12,i%2?body:light]),['rect',26,14,8,28,active?'ivory':'shadow']];
    else if(family==='gate')out=[['rect',8,8,6,44,body],['rect',46,8,6,44,body],['rect',8,8,44,7,body],['rect',10,48,40,5,body],...(active?[['ellipse',8,20,6,8,'ivory'],['ellipse',46,20,6,8,'ivory']]:[['rect',20,16,4,30,light],['rect',29,16,4,30,light],['rect',38,16,4,30,light]])];
    else if(family==='chamber')out=[['ellipse',8,12,44,36,body],['ellipse',14,16,32,28,'shadow'],['ellipse',22,20,16,20,light],['rect',12,46,8,7,body],['rect',40,46,8,7,body],['rect',4,27,8,6,light],['rect',48,27,8,6,light]];
    else if(family==='valve')out=[['rect',6,27,48,8,body],['ellipse',16,12,28,28,body],['ellipse',21,17,18,18,'shadow'],['ellipse',25,21,10,10,light],active?['rect',28,8,4,36,'ivory']:['rect',12,24,36,4,light],['rect',24,42,12,9,body]];
    else if(family==='reservoir')out=[['rect',14,10,32,36,body],['rect',19,14,22,28,'shadow'],['rect',20,active?22:34,20,active?18:6,light],['rect',9,23,8,7,body],['rect',44,32,9,6,body],['rect',16,46,6,7,body],['rect',38,46,6,7,body]];
    else out=[['rect',8,44,44,6,body],['rect',12,10,36,30,body],['rect',17,15,26,17,'shadow'],['rect',20,18,20,active?10:3,light],['ellipse',18,34,6,6,light],['ellipse',36,34,6,6,active?'ivory':'amber']];
    out.push(['rect',14+((hash>>>3)%8)*4,51,4,3,light]);
    return out.map(([shape,x,y,w,h,color])=>[shape,x+(hash%3),y+((hash>>>2)%2),w,h,color]);
  }
  return {role:brief.role,idle:parts(false),active:parts(true)};
}
