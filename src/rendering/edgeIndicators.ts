import { t } from '../i18n/index';
import { FONT_INFO } from '../core/typography';
import type { Game } from '../systems/game';
import { BALANCE as B } from '../config/balance';

const COLORS = ['#edb798','#e9ce84','#ff9679'];
const LABELS = ['elite','drill','boss'];
/** Eight angular bins merge crowds without allocating per-frame marker objects. */
export class EdgeIndicators {
  private readonly counts = new Uint16Array(8);
  private readonly kinds = new Int8Array(8);
  private readonly x = new Float32Array(8);
  private readonly y = new Float32Array(8);
  private width = 0;
  private height = 0;
  private offer(x: number, y: number, kind: number): void {
    if (x >= 10 && x <= this.width-10 && y >= 10 && y <= this.height-10) return;
    const dx=x-this.width/2,dy=y-this.height/2;
    const bin=Math.floor((Math.atan2(dy,dx)+Math.PI)/(Math.PI*2)*8)%8;
    this.counts[bin]++;
    if(kind>=this.kinds[bin]){this.kinds[bin]=kind;this.x[bin]=dx;this.y[bin]=dy;}
  }
  draw(game: Game, ctx: CanvasRenderingContext2D, cameraX: number, cameraY: number, scale: number, width: number, height: number): void {
    this.width=width;this.height=height;this.counts.fill(0);this.kinds.fill(-1);
    for(const enemy of game.enemies.items) if(enemy.active&&(enemy.kind==='boss'||enemy.kind==='tank'))
      this.offer((enemy.x-cameraX)*scale+width/2,(enemy.y-cameraY)*scale+height/2,enemy.kind==='boss'?2:0);
    for(const drill of game.drills) if(drill.stage<=game.expansionStage&&drill.stored>=B.expansion.drillCapacity-.01)
      this.offer((drill.x-cameraX)*scale+width/2,(drill.y-cameraY)*scale+height/2,1);
    const portrait=width<height,landscape=height<500&&!portrait;
    const left=landscape?210:26,right=width-(landscape?190:26);
    const top=portrait?Math.min(258,height/2-45):85,bottom=Math.max(height/2+45,height-(portrait?200:65));
    for(let i=0;i<8;i++){
      if(!this.counts[i])continue;
      const dx=this.x[i],dy=this.y[i],factor=Math.min(dx>0?(right-width/2)/dx:dx<0?(left-width/2)/dx:Infinity,dy>0?(bottom-height/2)/dy:dy<0?(top-height/2)/dy:Infinity);
      let x=width/2+dx*factor,y=height/2+dy*factor;
      if(!portrait&&!landscape){if(x<250&&y<350)x=258;if(x>width-220&&(y<260||y>height-210))x=width-228;}
      y=Math.max(top,Math.min(Math.max(top,bottom),y));
      const kind=this.kinds[i];
      ctx.save();ctx.translate(x,y);ctx.fillStyle='#0a151df2';ctx.beginPath();ctx.arc(0,0,20,0,Math.PI*2);ctx.fill();
      ctx.rotate(Math.atan2(dy,dx));ctx.strokeStyle=COLORS[kind];ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-5,-6);ctx.lineTo(3,0);ctx.lineTo(-5,6);ctx.moveTo(2,-6);ctx.lineTo(10,0);ctx.lineTo(2,6);ctx.stroke();
      ctx.rotate(-Math.atan2(dy,dx));ctx.font=`600 13px ${FONT_INFO}`;ctx.textAlign='center';ctx.fillStyle=COLORS[kind];
      ctx.fillText(t(LABELS[kind]),0,35,100);if(this.counts[i]>1)ctx.fillText(String(this.counts[i]),0,-25);ctx.restore();
    }
  }
}
