import { LevelDef } from './types';

/** Attract-mode machine behind the title (found by scripts/gen_demo.ts): pours for ever, middle kept clear for BUILD. */
export const DEMO = {"id":-1,"ch":0,"name":"Demo","seed":77,"time":60,"sol":[["gate",0,3,22,1],["belt",-1,18,8,23],["bumper",-1,3,5,0],["ramp",-1,21,11,23],["funnel",-1,4,10,0],["gate",2,22,9,2],["tramp",-1,20,15,2],["chute",-1,13,23,4],["fan",-1,22,22,13],["ramp",-1,24,15,23],["magnet",-1,24,22,0]],"walls":[],"parts":{},"hoppers":[{"x":5,"n":60,"pat":"01","mix":true},{"x":21,"n":60,"pat":"23","mix":true}],"bins":[{"x":1,"w":5,"c":0,"n":30},{"x":7,"w":5,"c":1,"n":30},{"x":14,"w":5,"c":2,"n":30},{"x":20,"w":5,"c":3,"n":30}]} as unknown as LevelDef;
