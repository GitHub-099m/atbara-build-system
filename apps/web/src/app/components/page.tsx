import DesignStudio from "../engineering/design-studio";

export default function DesignStudioRoute() {
  return <main dir="rtl" style={{maxWidth:1400,margin:"0 auto",padding:"20px 16px",background:"#f4f6f2",minHeight:"100vh"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",padding:"12px 0"}}>
      <div><strong>ATBARA BUILD SYSTEM</strong><div style={{fontSize:12,color:"#68766c"}}>رِواق | العمارة والتصميم</div></div>
      <a href="/" style={{color:"#315744",textDecoration:"none"}}>العودة إلى وحدات المنصة ←</a>
    </header>
    <DesignStudio />
  </main>;
}