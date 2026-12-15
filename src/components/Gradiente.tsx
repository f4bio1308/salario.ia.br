// Fundo do topo: gradiente fluido em WebGL puro (sem three.js), nas cores do papel e do carimbo.
// Ruído com deformação de domínio + granulação, no espírito do shadergradient, em ~3 KB.
import { useEffect, useRef } from "react";

const VERTEX = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAGMENT = `
precision mediump float;
uniform vec2 res;
uniform float t;

// Ruído simplex 2D (Ashima Arts, licença MIT)
vec3 permute(vec3 x){return mod(((x*34.)+1.)*x,289.);}
float snoise(vec2 v){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);
  m=m*m;m=m*m;
  vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.*dot(m,g);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}

void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec2 q=uv*vec2(res.x/res.y,1.)*1.1;
  float tt=t*.035;
  // deformação de domínio: o campo de ruído desloca a si mesmo (efeito de "tecido d'água")
  vec2 w=vec2(snoise(q+vec2(tt,-tt*.7)),snoise(q*1.3+vec2(-tt*.6,tt)+4.2));
  float n=snoise(q*.9+w*.85+vec2(tt*.4,0.));
  float n2=snoise(q*2.2-w*.5+7.1);

  vec3 papel=vec3(.937,.914,.863);
  vec3 ocre=vec3(.902,.827,.678);
  vec3 carimbo=vec3(.71,.188,.11);

  vec3 cor=mix(papel,ocre,smoothstep(-.6,.7,n));
  // o vermelho aparece só nas cristas, mais à direita (deixa o título legível à esquerda)
  float crista=smoothstep(.35,.95,n*.7+n2*.3)*smoothstep(.15,.95,uv.x);
  cor=mix(cor,carimbo,crista*.55);
  // luz suave, como reflexo em papel acetinado
  cor+=vec3(.06,.05,.03)*smoothstep(.4,1.,n2);
  // granulação
  cor+=(hash(gl_FragCoord.xy+fract(t))-.5)*.05;
  gl_FragColor=vec4(cor,1.);
}`;

export default function Gradiente() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!canvas || !gl) return; // sem WebGL, fica o gradiente CSS de fundo

    const compilar = (tipo: number, fonte: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "res");
    const uT = gl.getUniformLocation(prog, "t");

    // Meia resolução: o gradiente é suave e a granulação esconde a diferença
    const escala = 0.5;
    const ajustar = () => {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * escala));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * escala));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    const obs = new ResizeObserver(ajustar);
    obs.observe(canvas);
    ajustar();

    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visivel = true;
    const io = new IntersectionObserver(([e]) => (visivel = e.isIntersecting));
    io.observe(canvas);

    let quadro = 0;
    const inicio = performance.now();
    const desenhar = (agora: number) => {
      if (visivel) {
        gl.uniform1f(uT, parado ? 12 : 12 + (agora - inicio) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        canvas.dataset.pronto = "1";
      }
      if (!parado) quadro = requestAnimationFrame(desenhar);
    };
    quadro = requestAnimationFrame(desenhar);

    return () => {
      cancelAnimationFrame(quadro);
      obs.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={tela} className="gradiente" aria-hidden="true" />;
}
