import type {CapacitorConfig} from '@capacitor/cli';
const config:CapacitorConfig={
 appId:'com.osamaaboelfath.pharaohchess',appName:'PharChess',webDir:'dist',
 backgroundColor:'#061b30',
 server:{androidScheme:'https',iosScheme:'capacitor',hostname:'localhost',cleartext:false},
 android:{allowMixedContent:false,webContentsDebuggingEnabled:false},
 ios:{contentInset:'automatic',preferredContentMode:'mobile'},
};
export default config;
