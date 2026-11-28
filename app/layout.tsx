import {shareMetadata} from "../lib/share-metadata";
import {ViewportSync} from "../components/viewport-sync";
import type {Metadata,Viewport} from "next";
import "./site.css";
import "./dashboard.css";
import {LanguageProvider} from "../components/i18n";
export const metadata:Metadata={...shareMetadata(),applicationName:"PharChess",manifest:"/manifest.webmanifest",appleWebApp:{capable:true,title:"PharChess",statusBarStyle:"black-translucent"},formatDetection:{telephone:false},icons:{icon:"/icons/tut-icon-32.png",apple:"/icons/tut-icon-180.png"}};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#070a11"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl"><body><ViewportSync/><LanguageProvider>{children}</LanguageProvider></body></html>}
