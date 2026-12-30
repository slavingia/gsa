// The tabs are the system's own on iOS and the drawn glass capsule elsewhere. The choice is made where the layout is
// imported, so a web build never loads the native tabs (`components/tab-layout.ios.tsx`, `components/tab-layout.tsx`).
export { default } from '../../components/tab-layout';
