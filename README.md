# Meu portfólio

Meu site pessoal. Sou desenvolvedor full stack em Brasília.

**Site:** [nsantos.dev](https://nsantos.dev) · **Contato:** [contato@nsantos.dev](mailto:contato@nsantos.dev)

A home cabe em uma tela, e cada cartão abre a própria página: o [react-menu](https://github.com/dollyzn/react-menu), minha experiência, as tecnologias que uso, um treino de mira em 3D, com quatro armas, seis cenários, desafio do dia e trilha própria, e um pouco sobre mim. Tem também um console, como nos FPS: `Ctrl K`, ou a tecla à esquerda do 1.

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · next-intl · Three.js, só no treino de mira e ao inspecionar a arma

## Como rodar

Precisa de Node.js 24+ e [pnpm](https://pnpm.io) 9.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

| Comando         | O que faz                                                    |
| --------------- | ------------------------------------------------------------ |
| `pnpm dev`      | desenvolvimento, em [localhost:3000](http://localhost:3000)   |
| `pnpm build`    | build de produção                                            |
| `pnpm check`    | lint, tipos e testes de unidade                              |
| `pnpm test:e2e` | testes no navegador; precisa do `pnpm build` antes           |

Os testes no navegador abrem cada página em português e inglês, claro e escuro, no computador e no celular. Eles conferem acessibilidade com o axe e falham com qualquer aviso no console. Na primeira vez, rode `pnpm exec playwright install chromium`.

`NEXT_PUBLIC_SITE_URL` entra no build (endereço canônico, sitemap e Open Graph).

## Onde fica cada coisa

| Caminho                          | O quê                                                                    |
| -------------------------------- | ------------------------------------------------------------------------ |
| `src/content/`                   | experiência, telas e decisões do react-menu, nos dois idiomas            |
| `messages/`                      | textos da interface, nos dois idiomas                                    |
| `src/lib/site.ts`                | nome, e-mail e links                                                     |
| `src/aim/`                       | o treino de mira: cenários, armas, skins, som, progresso e a página de como foi feito |
| `src/lib/console/`               | comandos do console                                                      |
| `src/lib/look.ts`, `src/app/looks.css` | os temas escondidos, que os segredos do treino de mira liberam     |
| `src/lib/github/`                | mapa de contribuições, lido uma vez por dia da página pública do perfil  |
| `src/lib/{kitchen,network}`      | a lógica das demonstrações, a mesma do react-menu                        |
| `src/{lib,components}/recibo`    | o Recibo Livre: a leitura do comprovante, o cartão e o exemplo da página |
| `src/{lib,components}/robot`     | os robôs: o que ele faz e em que ordem, a mesa, o cartão e os controles  |
| `src/island/`, `src/components/island/` | a ilha do GitHub: o terreno, o céu, o clima e a cena 3D |
| `src/{lib,components}/pipo`      | o Pipo, o assistente de IA do react-menu: cartão, passeio do pedido e perguntas |
| `src/components/tech/`           | as tecnologias e os logos                                                |
| `src/resume/`                    | o currículo em PDF, gerado no build com os textos das páginas            |
| `src/share/`                     | a imagem que aparece quando alguém compartilha uma página                |

## Licença

MIT. Veja [LICENSE](./LICENSE).

Os pontos de mãos em `src/lab/shadows/real-hands.json`, usados só nos testes, foram lidos de fotos do [HaGRID](https://github.com/hukenovs/hagrid), CC BY-SA 4.0, e seguem a mesma licença.
