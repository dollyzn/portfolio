import { quietFocus } from "@/lib/quiet-focus";

/**
 * O cartão que vira tela, e volta. Uma mola só leva o progresso de 0 (cartão) a
 * 1 (tela aberta), e tudo é desenhado a partir dele. Por isso dá para desistir
 * no meio: o alvo muda e a mola segue de onde está, com a velocidade que tinha.
 */
type Box = { x: number; y: number; w: number; h: number; r: number };

/** Rapidez da mola, sem balanço: chega em uns 600 ms. */
const SPEED = 11;

let name: string | undefined;
let panel: HTMLElement | null = null;
/** A tela já saiu da página e o que encolhe é uma cópia. */
let copied = false;
let home: HTMLElement | null = null;
let card: HTMLElement | null = null;
let ghost: HTMLElement | null = null;
/** Onde está o cartão, na página: rolar no meio do caminho não tira a tela do rumo. */
let from: Box | null = null;
/** Onde fica a tela aberta, na janela. */
let to: Box | null = null;
/** Rolagem e largura da janela quando tudo foi medido. */
let scrolled = 0;
let width = 0;
let progress = 0;
let velocity = 0;
let target = 0;
let frame = 0;
let last = 0;
let leaving: { copy: HTMLElement; source: HTMLElement } | null = null;
let waiting: (() => void)[] = [];
/** Abriu com o teclado: na volta, o contorno mostra onde o foco está. */
let byKeyboard = false;
/** Troca o endereço para a home. Só roda quando a tela termina de fechar: até lá, desistir é só inverter a mola. */
let leave: (() => void) | undefined;
/** Clicado com a tela já fechada e o endereço ainda trocando: navegar ali se perde, então o clique espera. */
let again: HTMLAnchorElement | null = null;

/** Uma tela está abrindo ou fechando. Quem anima dentro da página pode esperar. */
const watchers = new Set<() => void>();
export const motion = {
  read: () => frame !== 0,
  subscribe(watcher: () => void) {
    watchers.add(watcher);
    return () => void watchers.delete(watcher);
  },
};
const announce = () => watchers.forEach((watcher) => watcher());

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, at: number) => a + (b - a) * at;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Onde a página começa: a reserva da barra de rolagem empurra o conteúdo para dentro. */
const edge = () => document.documentElement.getBoundingClientRect().left;

function boxOf(element: HTMLElement, radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0): Box {
  const { x, y, width: w, height: h } = element.getBoundingClientRect();
  return { x: x - edge(), y, w, h, r: Math.min(radius, w / 2, h / 2) };
}

/** Atrás de uma tela, a home nem é calculada (`globals.css`). Quem vai mostrar ou medir acorda ela antes. */
const wake = () => home && Object.assign(home.style, { visibility: "visible", contentVisibility: "visible" });
const clear = (element: HTMLElement | null, ...properties: string[]) => properties.forEach((property) => element?.style.removeProperty(property));

function copyOf(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  for (const attribute of ["id", "data-panel", "data-morph"]) for (const node of [copy, ...copy.querySelectorAll(`[${attribute}]`)]) node.removeAttribute(attribute);
  // A cópia de um canvas nasce em branco: leva o desenho junto.
  const drawings = element.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((canvas, at) => drawings[at].width && canvas.getContext("2d")?.drawImage(drawings[at], 0, 0));
  copy.inert = true;
  copy.style.pointerEvents = "none";
  return copy;
}

/** As animações da cópia começariam do zero, e o que passeia pelo cartão daria um pulo: elas seguem de onde estavam. */
function keepPace(element: HTMLElement, copy: HTMLElement) {
  const running = element.getAnimations({ subtree: true }).filter((one) => one instanceof CSSAnimation);
  if (!running.length) return;
  for (const one of copy.getAnimations({ subtree: true })) {
    if (!(one instanceof CSSAnimation)) continue;
    const twin = running.findIndex(({ animationName }) => animationName === one.animationName);
    if (twin >= 0) one.currentTime = running.splice(twin, 1)[0].currentTime;
  }
}

/** Desenha `element`, que mede `size`, na largura de `box`: aumenta sem distorcer e corta o que sobra. */
function fit(element: HTMLElement, size: Box, box: Box, scale = box.w / size.w) {
  element.style.transformOrigin = "0 0";
  element.style.transform = `translate(${box.x - size.x}px, ${box.y - size.y}px) scale(${scale})`;
  element.style.clipPath = `inset(0 ${size.w - box.w / scale}px ${size.h - box.h / scale}px 0 round ${box.r / scale}px)`;
}

function draw() {
  const at = progress;
  if (home) {
    wake();
    // Em tela estreita, aproximar demais só joga a home para fora.
    home.style.transform = `scale(${1 + at * Math.min(0.35, width / 4000)})`;
    home.style.opacity = String(1 - clamp(at / 0.6));
  }
  if (!panel) return;
  if (!from || !to) {
    panel.style.opacity = String(clamp(at));
    panel.style.transform = `translateY(${(1 - at) * 28}px) scale(${mix(0.96, 1, at)})`;
    return;
  }
  const box = { x: mix(from.x, to.x, at), y: mix(from.y, to.y + scrollY, at), w: mix(from.w, to.w, at), h: mix(from.h, to.h, at), r: mix(from.r, to.r, at) };
  const size = { ...to, y: to.y + scrolled };
  fit(panel, size, box, Math.max(box.w / to.w, box.h / to.h));
  // A troca acontece na primeira metade: o cartão começa a crescer e já vira a tela.
  const content = panel.firstElementChild as HTMLElement | null;
  if (content) content.style.opacity = String(clamp((at - 0.1) / 0.3));
  if (ghost) {
    fit(ghost, from, box);
    ghost.style.opacity = String(1 - clamp((at - 0.12) / 0.24));
  }
}

/** Uma folha do tamanho da página: o que se mexe rola junto com ela e nunca passa da borda. */
function spread(sheet: HTMLElement) {
  Object.assign(sheet.style, { position: "absolute", inset: "0 auto auto 0", width: "100%", height: `${document.documentElement.scrollHeight}px` });
}

/** Tira a tela da janela e prende na página, no mesmo lugar, em camadas próprias da placa de vídeo. */
function lift() {
  for (const layer of [home, panel, panel?.firstElementChild as HTMLElement | null]) if (layer) layer.style.willChange = "transform, opacity";
  if (!panel || !from || !to) return;
  spread(panel.parentElement!);
  Object.assign(panel.style, { inset: `${to.y + scrolled}px auto auto ${to.x}px`, width: `${to.w}px`, height: `${to.h}px` });
}

function lower() {
  clear(panel?.parentElement ?? null, "position", "inset", "width", "height");
  clear(panel, "transform", "transform-origin", "clip-path", "opacity", "inset", "width", "height", "will-change");
  clear(panel?.firstElementChild as HTMLElement | null, "opacity", "will-change");
}

function dropGhost() {
  ghost?.parentElement?.remove();
  ghost = null;
}

/** Mede o cartão de origem e põe uma cópia dele por cima da tela. */
function prepare() {
  home = document.querySelector<HTMLElement>("[data-home]");
  // Antes de medir: escondida e depois à mostra, a home inteira teria o estilo refeito duas vezes.
  wake();
  card = name ? (home?.querySelector<HTMLElement>(`[data-morph="${name}"]`) ?? null) : null;
  clear(home, "transform");
  lower();
  // Já conta como em movimento: a margem da barra de rolagem volta antes de medir.
  if (panel) panel.dataset.moving = "";
  scrolled = scrollY;
  width = innerWidth;
  from = card && boxOf(card);
  to = panel && boxOf(panel);
  if (home) {
    const area = home.getBoundingClientRect();
    home.style.transformOrigin = from ? `${from.x + from.w / 2 - (area.x - edge())}px ${from.y + from.h / 2 - area.y}px` : `50% ${innerHeight / 2 - area.y}px`;
  }
  dropGhost();
  if (from) from.y += scrolled;
  lift();
  if (!card || !from) return;
  ghost = copyOf(card);
  ghost.ariaHidden = "true";
  // Sem fundo nem borda: quem cresce é a tela, a cópia só traz o conteúdo do cartão.
  Object.assign(ghost.style, { position: "absolute", margin: "0", left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px`, translate: "none", transition: "none", willChange: "transform, opacity", background: "none", borderColor: "transparent", boxShadow: "none" });
  const sheet = document.createElement("div");
  spread(sheet);
  Object.assign(sheet.style, { zIndex: "41", overflow: "clip", pointerEvents: "none" });
  sheet.append(ghost);
  document.body.append(sheet);
  keepPace(card, ghost);
  // Transparente, e não escondido: assim ele ainda recebe o clique de quem mudou de ideia.
  card.style.opacity = "0";
  card.style.transition = "none";
}

function returnFocus() {
  if (!home || home.closest("[inert]") || (document.activeElement && document.activeElement !== document.body)) return;
  const link = card?.closest("a") ?? card?.querySelector<HTMLElement>(".card-link, a");
  if (byKeyboard) link?.focus({ preventScroll: true });
  else quietFocus(link);
}

/** Chegou em uma das pontas: tira tudo que era só da animação. */
function settle() {
  cancelAnimationFrame(frame);
  frame = 0;
  velocity = 0;
  progress = target;
  dropGhost();
  clear(home, "transform", "transform-origin", "opacity", "visibility", "content-visibility", "will-change");
  clear(card, "opacity", "transition");
  if (target === 1) {
    delete panel?.dataset.moving;
    lower();
    clear(panel, "visibility", "pointer-events");
    waiting.forEach((done) => done());
    waiting = [];
  } else if (copied) {
    panel?.parentElement?.remove();
    panel = null;
    copied = false;
    returnFocus();
  } else if (panel) {
    // Fechou. Agora sim troca o endereço, com a tela já fora de vista.
    panel.style.visibility = "hidden";
    wake();
    const go = leave;
    leave = undefined;
    go?.();
  }
  announce();
}

function step(now: number) {
  // Virou o celular: as medidas não valem mais, vai direto para o fim.
  if (innerWidth !== width) return settle();
  // O primeiro quadro vem depois do React montar a tela: esse tempo não conta.
  const seconds = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
  last = now;
  // Passos curtos: a mola fica igual em 60 e em 144 Hz.
  for (let left = seconds; left > 0; left -= 0.004) {
    const slice = Math.min(left, 0.004);
    velocity += (SPEED * SPEED * (target - progress) - 2 * SPEED * velocity) * slice;
    progress += velocity * slice;
  }
  if (Math.abs(target - progress) < 0.0015 && Math.abs(velocity) < 0.02) return settle();
  draw();
  frame = requestAnimationFrame(step);
}

function run(next: 0 | 1) {
  target = next;
  if (still()) return settle();
  if (panel) panel.dataset.moving = "";
  draw();
  if (frame) return;
  last = 0;
  frame = requestAnimationFrame(step);
  announce();
}

function dissolve(copy: HTMLElement) {
  const gone = () => copy.remove();
  if (still()) return gone();
  copy.animate([{ opacity: 0 }], { duration: 160, easing: "ease-out", fill: "forwards" }).finished.then(gone, gone);
}

/** A tela entrou na página. */
export function openPanel(node: HTMLElement, id?: string) {
  const fromPanel = leaving !== null;
  if (leaving) {
    const { copy, source } = leaving;
    leaving = null;
    // Abriu outro cartão enquanto este fechava: ele some no caminho, sem piscar.
    if (source !== node && target === 0 && name !== id) dissolve(copy);
    else copy.remove();
    // O React em desenvolvimento desmonta e monta de novo só para conferir.
    if (source === node) return;
  }
  if (fromPanel && target === 1) {
    // De uma tela para outra: não passa pela home.
    panel = node;
    name = id;
    settle();
    if (!still()) node.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    return;
  }
  const back = target === 0 && progress > 0 && copied && name === id;
  if (back) {
    panel?.parentElement?.remove();
  } else {
    if (copied && panel) {
      dissolve(panel.parentElement!);
      panel = null;
      copied = false;
    }
    leave = undefined;
    if (frame) settle();
    progress = 0;
  }
  panel = node;
  copied = false;
  name = id;
  if (back) {
    lift();
    return run(1);
  }
  // Entrou direto por este endereço: não há cartão de onde crescer.
  if (!document.querySelector("[data-home]")) {
    progress = target = 1;
    return;
  }
  document.documentElement.removeAttribute("data-intro");
  byKeyboard = Boolean(document.activeElement?.matches("[data-home] :focus-visible"));
  prepare();
  run(1);
}

/** O cursor chegou no X: a home já se arruma, e a animação começa sem engasgar. */
export const rouseHome = () => document.querySelector<HTMLElement>("[data-home]")?.style.setProperty("content-visibility", "visible");

/** Encolhe a tela; `go` troca o endereço quando ela chegar no cartão. */
export function closePanel(go?: () => void) {
  if (!panel || target === 0) return;
  leave = go;
  document.documentElement.removeAttribute("data-intro");
  panel.dataset.closing = "";
  if (!copied) {
    // A home já responde ao clique, mesmo antes de o endereço mudar.
    panel.style.pointerEvents = "none";
    setInert(false);
    document.addEventListener("click", regret, { capture: true });
  }
  // Por último: é aqui que o navegador para e mede, com tudo já mudado.
  if (!frame) prepare();
  run(0);
}

const setInert = (value: boolean) => {
  // A de agora: trocar de idioma monta outra home.
  const sheet = document.querySelector("[data-home]")?.parentElement;
  if (sheet) sheet.inert = value;
};

/** Clicou para a mesma tela enquanto ela ainda fechava: volta a abrir. */
function regret(event: MouseEvent) {
  const link = (event.target as Element).closest("a");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!panel || copied || target === 1) return;
  // Outra aba, arquivo ou um ponto da própria página: nada disso troca de tela.
  if (link.origin !== location.origin || link.target === "_blank" || link.hasAttribute("download") || link.hash) return;
  // Vale qualquer link, e não só o cartão: o endereço ainda é o desta tela, e navegar para ele não faria nada.
  if (link.pathname !== location.pathname) {
    // Foi para outra tela: a volta para a home não pode passar por cima desse clique.
    leave = undefined;
    again = null;
    return;
  }
  event.preventDefault();
  if (!leave) {
    again = link;
    return;
  }
  leave = undefined;
  document.removeEventListener("click", regret, { capture: true });
  delete panel.dataset.closing;
  setInert(true);
  if (!frame) {
    clear(panel, "visibility");
    prepare();
  }
  run(1);
}

/** A tela vai sair da página (X, Esc, voltar do navegador): uma cópia termina a animação. */
export function leavePanel(node: HTMLElement) {
  document.removeEventListener("click", regret, { capture: true });
  leave = undefined;
  waiting = [];
  if (target === 0 && progress === 0) {
    panel = null;
    clear(home, "visibility", "content-visibility");
    const link = again;
    again = null;
    if (link) setTimeout(() => link.click());
    else queueMicrotask(returnFocus);
    return;
  }
  const copy = copyOf(node.parentElement!);
  copy.ariaHidden = "true";
  document.body.append(copy);
  const scroller = node.querySelector(".panel-body");
  const sameScroller = copy.querySelector(".panel-body");
  if (scroller && sameScroller) sameScroller.scrollTop = scroller.scrollTop;
  leaving = { copy, source: node };
  queueMicrotask(() => {
    if (!leaving) return;
    leaving = null;
    panel = copy.firstElementChild as HTMLElement;
    copied = true;
    if (target === 0) draw();
    else closePanel();
  });
}

/** Espera a tela abrir por inteiro: trabalho pesado, como montar a sala 3D, não trava a animação. */
export const whenSettled = () => new Promise<void>((done) => (frame ? void waiting.push(done) : done()));
