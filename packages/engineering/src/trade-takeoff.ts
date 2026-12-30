export type TradeTakeoffInput = {
  wastePercent: number;
  masonry: { wallLengthM: number; wallHeightM: number; openingsM2: number; unitsPerM2: number };
  plaster: { wallAreaM2: number; openingsM2: number };
  tiles: { floorAreaM2: number };
  paint: { surfaceAreaM2: number };
  waterproofing: { areaM2: number };
  plumbing: { coldPipeM: number; hotPipeM: number; drainagePipeM: number; fixtures: number };
  electrical: { lightingPoints: number; socketPoints: number; boards: number };
  openings: { doors: number; windows: number; glazingM2: number };
  hvac: { acUnits: number; ductAreaM2: number };
  external: { pavingM2: number; fenceLengthM: number };
};
export type TradeBoqLine = { code:string; category:string; description:string; unit:string; quantity:number; formula:string; basis:string; wasteApplied:boolean };
const MAX = Number.MAX_SAFE_INTEGER;
const round=(n:number)=>{if(!Number.isFinite(n)||n<0||n>MAX)throw new Error("كمية الحصر خارج النطاق الحسابي الآمن.");const result=Math.round((n+Number.EPSILON)*1000)/1000;if(!Number.isFinite(result)||result>MAX)throw new Error("نتيجة التقريب خارج النطاق الحسابي الآمن.");return result;};
function nonNegative(n:number,label:string){if(!Number.isFinite(n)||n<0||n>MAX)throw new Error(label+" يجب أن تكون قيمة غير سالبة وضمن النطاق الآمن");}
export function calculateTradeTakeoff(x:TradeTakeoffInput){
  nonNegative(x.wastePercent,"الهالك");
  if(x.wastePercent>100)throw new Error("الهالك لا يمكن أن يتجاوز 100%");
  const numericInputs:Array<[number,string]>=[
    [x.masonry.wallLengthM,"طول الحائط"],[x.masonry.wallHeightM,"ارتفاع الحائط"],[x.masonry.openingsM2,"فتحات المباني"],[x.masonry.unitsPerM2,"معدل وحدات البلوك"],
    [x.plaster.wallAreaM2,"مساحة البياض"],[x.plaster.openingsM2,"فتحات البياض"],[x.tiles.floorAreaM2,"مساحة البلاط"],[x.paint.surfaceAreaM2,"مساحة الدهان"],[x.waterproofing.areaM2,"مساحة العزل"],
    [x.plumbing.coldPipeM,"مواسير المياه الباردة"],[x.plumbing.hotPipeM,"مواسير المياه الساخنة"],[x.plumbing.drainagePipeM,"مواسير الصرف"],[x.plumbing.fixtures,"الأدوات الصحية"],
    [x.electrical.lightingPoints,"نقاط الإنارة"],[x.electrical.socketPoints,"نقاط المقابس"],[x.electrical.boards,"لوحات التوزيع"],
    [x.openings.doors,"الأبواب"],[x.openings.windows,"النوافذ"],[x.openings.glazingM2,"مساحة الزجاج"],[x.hvac.acUnits,"وحدات التكييف"],[x.hvac.ductAreaM2,"مجاري الهواء"],
    [x.external.pavingM2,"مساحة الرصف"],[x.external.fenceLengthM,"طول السور"]
  ];
  for(const [value,label] of numericInputs)nonNegative(value,label);
  const countInputs:Array<[number,string]>=[
    [x.plumbing.fixtures,"الأدوات الصحية"],[x.electrical.lightingPoints,"نقاط الإنارة"],[x.electrical.socketPoints,"نقاط المقابس"],[x.electrical.boards,"لوحات التوزيع"],
    [x.openings.doors,"الأبواب"],[x.openings.windows,"النوافذ"],[x.hvac.acUnits,"وحدات التكييف"]
  ];
  for(const [value,label] of countInputs)if(!Number.isSafeInteger(value))throw new Error(label+" يجب أن يكون عدداً صحيحاً ضمن النطاق الآمن");
  if(x.masonry.wallLengthM*x.masonry.wallHeightM<x.masonry.openingsM2)throw new Error("مساحة فتحات المباني أكبر من المساحة الإجمالية للحوائط");
  if(x.plaster.wallAreaM2<x.plaster.openingsM2)throw new Error("مساحة فتحات البياض أكبر من مساحة الحوائط");
  if(x.masonry.wallLengthM*x.masonry.wallHeightM>x.masonry.openingsM2 && x.masonry.unitsPerM2<=0)throw new Error("معدل وحدات البلوك لكل متر مربع يجب أن يكون أكبر من صفر");
  const lines:TradeBoqLine[]=[];
  const add=(code:string,category:string,description:string,unit:string,quantity:number,formula:string,basis:string,wasteApplied=true,roundUp=false)=>{
    if(!Number.isFinite(quantity)||quantity<0||quantity>Number.MAX_SAFE_INTEGER)throw new Error("نتيجة الحصر خارج النطاق الحسابي المسموح؛ راجع الأبعاد والمدخلات.");
    if(quantity>0){
      const adjusted=quantity*(wasteApplied?1+x.wastePercent/100:1);
      if(!Number.isFinite(adjusted)||adjusted>Number.MAX_SAFE_INTEGER)throw new Error("الكمية بعد إضافة الهالك تتجاوز النطاق الحسابي المسموح.");
      const safeQuantity=round(roundUp?Math.ceil(adjusted):adjusted);
      if(!Number.isFinite(safeQuantity))throw new Error("تعذر تقريب كمية أحد البنود بصورة آمنة.");
      lines.push({code,category,description,unit,quantity:safeQuantity,formula,basis,wasteApplied});
    }
  };
  const m=x.masonry, netWall=Math.max(0,m.wallLengthM*m.wallHeightM-m.openingsM2);
  add("MAS-AREA","المباني","مساحة المباني الصافية","م²",netWall,"(طول الحائط × الارتفاع) − مساحات الفتحات","قياس واجهات الحوائط؛ تخصم الفتحات المدخلة.");
  add("MAS-UNIT","المباني","وحدات الطوب/البلوك التقديرية","حبة",netWall*m.unitsPerM2,"مساحة المباني الصافية × عدد الوحدات/م²","يعتمد على مقاس الوحدة وسُمك اللحامات ونمط الربط؛ تحقق من معدل المورد.",true,true);
  const plaster=Math.max(0,x.plaster.wallAreaM2-x.plaster.openingsM2);
  add("PLS-AREA","البياض والمحارة","مساحة البياض الصافية","م²",plaster,"مساحة الحوائط − الفتحات","يحدد عدد الأوجه ونطاق البياض في المخططات؛ هذا الحقل يمثل مجموع المساحات المقاسة.");
  add("TIL-FLR","الأرضيات والتكسية","بلاط/تكسية الأرضيات","م²",x.tiles.floorAreaM2,"المساحة الصافية للأرضيات","لا يشمل الوزرات أو الدرج أو التكسية الرأسية ما لم تدخل ضمن المساحة.");
  add("PNT-AREA","الدهانات","مساحة الأسطح المطلية","م²",x.paint.surfaceAreaM2,"مجموع مساحات الأسطح المطلية","كمية مساحة؛ عدد الأوجه والتغطية الفعلية يحددان استهلاك الدهان في تحليل السعر.");
  add("WPR-AREA","العزل","مساحة العزل المائي/الحراري","م²",x.waterproofing.areaM2,"مساحة الأسطح المعزولة","تضاف الرفعات والتراكبات والتفاصيل حسب نظام العزل المعتمد.");
  add("PLB-COLD","السباكة","مواسير تغذية مياه باردة","م ط",x.plumbing.coldPipeM,"مجموع أطوال المسارات المقاسة","تفصل الأقطار والمواد والضغط في جدول تفصيلي قبل الشراء.");
  add("PLB-HOT","السباكة","مواسير تغذية مياه ساخنة","م ط",x.plumbing.hotPipeM,"مجموع أطوال المسارات المقاسة","تفصل الأقطار والمواد والعزل الحراري حسب التصميم.");
  add("PLB-DRAIN","السباكة والصرف","مواسير الصرف والتهوية","م ط",x.plumbing.drainagePipeM,"مجموع أطوال المسارات المقاسة","تفصل الأقطار والميول والمواد ونقاط التنظيف حسب المخططات.");
  add("PLB-FIX","السباكة","الأدوات الصحية ونقاط التجهيز","عدد",x.plumbing.fixtures,"حصر عدد القطع/النقاط","يجب تفصيل نوع القطعة وملحقاتها ومواصفاتها في جدول التجهيزات.",false);
  add("ELE-LGT","الكهرباء","نقاط الإنارة","نقطة",x.electrical.lightingPoints,"عدد نقاط الإنارة","يشمل تعريف النقطة فقط؛ لا يحسب أطوال الأسلاك أو الأحمال.");
  add("ELE-SKT","الكهرباء","نقاط المقابس والقوى","نقطة",x.electrical.socketPoints,"عدد نقاط المقابس","تفصل الدوائر والأحمال والحماية وفق المخططات الكهربائية.");
  add("ELE-DB","الكهرباء","لوحات التوزيع","عدد",x.electrical.boards,"عدد اللوحات","السعات والقواطع ومخطط الدوائر عناصر مواصفات منفصلة.",false);
  add("DR-DOOR","الأبواب والنوافذ","الأبواب","عدد",x.openings.doors,"عدد الأبواب بجدول الفتحات","تحتاج جدول أنواع ومقاسات وخامات وإكسسوارات.",false);
  add("DR-WIN","الأبواب والنوافذ","النوافذ","عدد",x.openings.windows,"عدد النوافذ بجدول الفتحات","تحتاج جدول أنواع ومقاسات وقطاعات وزجاج.",false);
  add("DR-GLZ","الزجاج","مساحة الزجاج","م²",x.openings.glazingM2,"مجموع العرض × الارتفاع للوح الزجاج","السماكة والنوع والمعالجة حسب المواصفات.");
  add("HVAC-AC","التكييف والتهوية","وحدات تكييف","عدد",x.hvac.acUnits,"عدد الوحدات","السعة والتوصيلات والتصريف والتغذية الكهربائية تحدد بجدول المعدات.",false);
  add("HVAC-DUCT","التكييف والتهوية","مساحة مجاري الهواء","م²",x.hvac.ductAreaM2,"مساحة سطح مجاري الهواء","لا يغني عن حساب الأحجام والضغوط وفواقد الهواء.");
  add("EXT-PAV","الأعمال الخارجية","الرصف والإنترلوك","م²",x.external.pavingM2,"المساحة الأفقية للرصف","طبقات التأسيس والفرشة والبردورات تحصر كبنود منفصلة.");
  add("EXT-FNC","الأعمال الخارجية","السور","م ط",x.external.fenceLengthM,"مجموع أطوال السور","لا يشمل القواعد والأعمدة والبوابات؛ تحصر منفصلة.");
  return {lines,totals:{lineCount:lines.length,wastePercent:x.wastePercent},disclaimer:"حصر كميات أولي مبني على القياسات الإجمالية التي أدخلها المستخدم، وليس بديلاً عن القياس من المخططات التنفيذية أو جداول التخصصات. لا يحسب التصميم أو الأحمال أو الأقطار أو المقاطع أو السعات. يجب فصل البنود حسب النوع والمقاس والمادة والمواصفة ومراجعتها واعتمادها بواسطة المهندس المختص.",references:[
    {code:"RICS NRM",title:"منهجية قياس وتصنيف أعمال البناء؛ يجب اعتماد الإصدار والعقد المحلي قبل التطبيق."},
    {code:"POMI / CESMM",title:"مراجع لأسس قياس الأعمال والكميات؛ لا تُستخدم دون تحديد الإصدار ونطاق التطبيق."},
    {code:"ISO 80000",title:"مرجع الكميات والوحدات والرموز."},
    {code:"ASTM / BS / EN",title:"تُحدد مواصفة المادة والاختبار المناسبة لكل بند في مواصفات المشروع؛ لم تُفترض مادة أو درجة بعينها هنا."}
  ]};
}
