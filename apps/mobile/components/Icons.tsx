import Svg, { Circle, Path } from "react-native-svg";

type P = { color: string; size?: number };
const S = ({ size = 22, color, children }: P & { children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</Svg>
);
export const IconHome = (p: P) => <S {...p}><Path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></S>;
export const IconList = (p: P) => <S {...p}><Path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></S>;
export const IconChart = (p: P) => <S {...p}><Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></S>;
export const IconGear = (p: P) => <S {...p}><Circle cx={12} cy={12} r={3} /><Path d="M9.5 5.1 9.6 2.3h4.8l.1 2.8 2.2 1.3 2.5-1.3 2.4 4.1-2.4 1.5v2.6l2.4 1.5-2.4 4.1-2.5-1.3-2.2 1.3-.1 2.8H9.6l-.1-2.8-2.2-1.3-2.5 1.3-2.4-4.1 2.4-1.5v-2.6L2.4 9.2l2.4-4.1 2.5 1.3z" /></S>;
export const IconPlus = (p: P) => <S {...p}><Path d="M12 5v14M5 12h14" /></S>;
export const IconMinus = (p: P) => <S {...p}><Path d="M5 12h14" /></S>;
export const IconBolt = (p: P) => <S {...p}><Path d="M13 2 4 14h7l-1 8 9-12h-7z" /></S>;
export const IconDown = (p: P) => <S {...p}><Path d="m6 9 6 6 6-6" /></S>;
export const IconCheck = (p: P) => <S {...p}><Path d="M20 6 9 17l-5-5" /></S>;
export const IconCamera = (p: P) => <S {...p}><Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><Circle cx={12} cy={13} r={3.5} /></S>;
export const IconGlobe = (p: P) => <S {...p}><Circle cx={12} cy={12} r={9} /><Path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></S>;
export const IconSun = (p: P) => <S {...p}><Circle cx={12} cy={12} r={4} /><Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>;
export const IconMoon = (p: P) => <S {...p}><Path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" /></S>;
export const IconContact = (p: P) => <S {...p}><Circle cx={12} cy={8} r={4} /><Path d="M4 21a8 8 0 0 1 16 0" /></S>;
export const IconBell = (p: P) => <S {...p}><Path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2.2 2.2 0 0 0 4 0" /></S>;
export const IconLock = (p: P) => <S {...p}><Path d="M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3" /></S>;
export const IconSearch = (p: P) => <S {...p}><Circle cx={11} cy={11} r={7} /><Path d="m20 20-3.5-3.5" /></S>;
export const IconBack = (p: P) => <S {...p}><Path d="m15 18-6-6 6-6" /></S>;
export const IconSend = (p: P) => <S {...p}><Path d="M22 2 11 13M22 2 15 22l-4-9-9-4 20-7z" /></S>;
export const IconShare = (p: P) => <S {...p}><Circle cx={18} cy={5} r={3} /><Circle cx={6} cy={12} r={3} /><Circle cx={18} cy={19} r={3} /><Path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></S>;
export const IconLogout = (p: P) => <S {...p}><Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></S>;
export const IconEye = (p: P) => <S {...p}><Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><Circle cx={12} cy={12} r={3} /></S>;
export const IconEyeOff = (p: P) => <S {...p}><Path d="M9.9 4.2A10 10 0 0 1 12 4c6.4 0 10 8 10 8a18 18 0 0 1-2.2 3.2M6.6 6.6A18 18 0 0 0 2 12s3.6 8 10 8a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></S>;
export const IconUndo = (p: P) => <S {...p}><Path d="M9 14 4 9l5-5" /><Path d="M4 9h11a5 5 0 0 1 0 10h-3" /></S>;
export const IconTrash = (p: P) => <S {...p}><Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></S>;
export const IconHistory = (p: P) => <S {...p}><Path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></S>;
export const IconFilter = (p: P) => <S {...p}><Path d="M4 6h16M7 12h10M10 18h4" /></S>;
export const IconCopy = (p: P) => <S {...p}><Path d="M9 9h11v11H9z" /><Path d="M5 15H4V4h11v1" /></S>;
export const IconDownload = (p: P) => <S {...p}><Path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></S>;
