import { deflate as pd } from 'pako';
export const deflate = (u8) => pd(u8);
