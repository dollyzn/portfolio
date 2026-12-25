import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Um fundo vazio com a luz do jogo, para mostrar a arma fora dele. O que entrar em `pivot` gira junto. */
export function createStudio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  const generator = new T.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  generator.dispose();
  const lamp = new T.DirectionalLight(0xffffff, 2.2);
  lamp.position.set(-1, 2, 3);
  const pivot = new T.Group();
  scene.add(lamp, pivot);
  return { renderer, scene, pivot };
}
