import { projects, site } from "@/lib/site";
import type { LocaleContent } from "./types";

export const pt: LocaleContent = {
  jobs: [
    {
      company: "Quaestum Consultoria Empresarial",
      short: "Quaestum",
      years: "desde 2023",
      role: "Desenvolvedor web",
      period: "out. 2023 até hoje",
      summary: "Aplicações full stack, da interface às regras de negócio e integrações.",
      highlights: [
        "Sistema de gestão de eventos: reservas, inscrições e check-in.",
        "Integração com gateway de pagamento e outros serviços externos.",
        "APIs REST com autenticação e controle de acesso.",
        "Robôs (RPA) em Python que automatizam tarefas repetitivas, com Selenium e PyAutoGUI.",
      ],
    },
    {
      company: "Fale Alto",
      short: "Fale Alto",
      years: "2022 a 2023",
      role: "Desenvolvedor web",
      period: "nov. 2022 a out. 2023",
      summary: "Sites e landing pages, do levantamento com o cliente à manutenção.",
      highlights: [
        "Páginas responsivas em React e temas WordPress.",
        "Análise de métricas das páginas para achar o que melhorar.",
        "Automações internas para tirar trabalho repetitivo do time.",
      ],
    },
    {
      company: "CERO Imagem Digital",
      short: "CERO Imagem",
      years: "2021 a 2022",
      role: "Estagiário de TI",
      period: "set. 2021 a set. 2022",
      summary: "Suporte, redes e servidores. Foi onde comecei a automatizar o que dava.",
      highlights: [],
    },
  ],
  education: [
    { course: "Engenharia de Software", school: "Universidade Cruzeiro do Sul", period: "2025 a 2029" },
    { course: "Técnico em Informática", school: "Instituto Federal Fluminense", period: "2021 a 2023" },
  ],
  resume: {
    title: "currículo",
    place: "Brasília, DF",
    summary:
      "Desenvolvedor full stack, na web desde 2022. Trabalho com React, Node.js, TypeScript e SQL, da interface às regras de negócio e integrações. Criei o react-menu, sistema de pedidos que está em uso no carrinho de pastel da minha família, com cobrança direto na maquininha.",
    projectsTitle: "Projetos",
    projects: [
      {
        name: "react-menu",
        what: "Cardápio, pedidos, cozinha, estoque e pagamento para restaurantes",
        points: [
          "Em uso na JJ Pastéis, um carrinho de praia: mais de 1.500 pedidos em seis semanas, com pagamento integrado à maquininha.",
          "A cozinha agrupa pastéis iguais sem deixar o pedido mais antigo para trás.",
          "Rede ruim não duplica pedido: toda escrita leva uma chave de idempotência.",
          "No WhatsApp, a IA monta o carrinho, a API calcula o preço e só o cliente confirma.",
        ],
        stack: "TypeScript, Next.js, AdonisJS, PostgreSQL, Redis e Docker",
        href: projects.reactMenu,
      },
      {
        name: "Recibo Livre",
        what: "Transforma o comprovante de Pix em PDF em um recibo pronto para assinar",
        points: ["Lê o PDF no próprio navegador, sem enviar nada para um servidor."],
        stack: "TypeScript e Next.js",
        href: projects.recibo.repo,
      },
      {
        name: "nsantos.dev",
        what: "Meu portfólio, com um treino de mira em 3D",
        points: ["Testes automáticos nos dois idiomas e nos dois temas, com checagem de acessibilidade."],
        stack: "TypeScript, Next.js, Three.js e Playwright",
        href: site.repo,
      },
    ],
    educationTitle: "Formação e idiomas",
    languagesTitle: "Idiomas",
    languages: "Português nativo. Inglês intermediário a avançado.",
  },
  screens: [
    {
      image: "menu",
      tab: "Cardápio",
      alt: "Cardápio da JJ Pastéis, com a foto das tendas na praia e os pastéis simples.",
    },
    {
      image: "pos",
      tab: "Balcão",
      alt: "Tela de novo pedido, com busca, categorias e a lista de pastéis com foto e preço.",
    },
    {
      image: "orders",
      tab: "Pedidos",
      alt: "Quadro de pedidos com as colunas na fila, em preparo e prontos para retirada.",
    },
    {
      image: "kitchen",
      tab: "Cozinha",
      alt: "Tela da cozinha: fazer agora dois pastéis de queijo, com a quantidade de massa e mussarela a separar.",
    },
    {
      image: "inventory",
      tab: "Estoque",
      alt: "Tela de estoque com ingredientes, quantidade atual e botões de entrada, perda e contagem.",
    },
  ],
  decisions: [
    {
      id: "cozinha",
      title: "Agrupar pastéis iguais sem furar a fila",
      problem:
        "Fritar um de carne, um de queijo e outro de carne é trocar de recheio três vezes. Mas juntar tudo que é igual faz o primeiro cliente esperar demais.",
      decision:
        "A cozinha sempre parte do pastel mais antigo e puxa os iguais, só até três pedidos à frente. É uma função pura, testada, e cada loja escolhe o limite.",
      discarded: "Ordem de chegada pura (repete preparo) e agrupar sem limite (pedido antigo nunca sai).",
      cost: "O limite nasceu do teste no carrinho: ver dois pedidos novos saindo antes do primeiro parecia errado para quem esperava.",
      adr: "0009-orders-kitchen-batching-and-inventory",
      adrNumber: "0009",
    },
    {
      id: "rede",
      title: "O sinal da praia cai, o pedido não duplica",
      problem:
        "O pedido chegava na API, mas a resposta se perdia no caminho. Tentar de novo criava dois pedidos. Não tentar deixava todo mundo na dúvida.",
      decision:
        "Toda escrita leva uma chave de idempotência. Se a mesma chave voltar, a API repete a resposta em vez de repetir a ação. Nos pedidos, a chave também é única no banco.",
      discarded: "Adivinhar duplicata por cliente e horário: quebraria quem pede o mesmo pastel duas vezes de propósito.",
      cost: "O Redis virou obrigatório, e todo endpoint novo precisa ser seguro de repetir.",
      adr: "0013-idempotent-writes",
      adrNumber: "0013",
    },
    {
      id: "tempo-real",
      title: "Tempo real é aviso, não é dado",
      problem: "Se a tela da cozinha depende do evento para saber o pedido, um evento perdido vira um pastel esquecido.",
      decision:
        "O evento só diz que algo mudou. A tela busca o estado por HTTP, e busca de novo quando a conexão volta.",
      discarded: "Socket.IO, que exigia manter e proteger um segundo canal para um tráfego que só vai em uma direção.",
      cost: "Uma requisição a mais por mudança. Em troca, perder um evento não deixa nenhuma tela velha.",
      adr: "0004-realtime-with-transmit-sse",
      adrNumber: "0004",
    },
    {
      id: "maquininha",
      title: "A maquininha já sabe o valor",
      problem: "Digitar na maquininha o total que está na tela é lento e dá erro. E o pagamento não voltava para o sistema.",
      decision:
        "O balcão manda a cobrança para a maquininha e espera a resposta. Se o aviso de pagamento não chegar, uma tarefa confere cada cobrança depois do prazo.",
      discarded: "Confiar só no webhook: em rede ruim, uma aprovação sumiria.",
      cost: "Pagou duas vezes? O sistema descobre qual pagamento valeu e devolve o outro.",
      adr: "0020-mercado-pago-point",
      adrNumber: "0020",
    },
    {
      id: "whatsapp",
      title: "A IA monta o carrinho, quem confirma é o cliente",
      problem: "Muita gente pede por mensagem ou áudio. Um modelo de linguagem entende o pedido, mas também pode entender errado.",
      decision:
        "A IA só tem ferramentas para mexer no carrinho. Quem calcula o preço é a API, e o pedido só existe quando o cliente toca em Confirmar.",
      discarded: "Dar à IA uma ferramenta que cria pedidos, e o catálogo nativo do WhatsApp, que não aceita adicionais.",
      cost: "Um toque a mais para o cliente, em troca de nenhum pedido inventado.",
      adr: "0030-whatsapp-attendant",
      adrNumber: "0030",
    },
  ],
  colophon: [
    {
      title: "Uma home calma",
      body: "A primeira tela cabe inteira em um computador. O que é grande abre só quando você pede: cada cartão cresce até virar a página dele enquanto a home se aproxima, e dá para desistir no meio do caminho.",
    },
    {
      title: "Poucas dependências",
      body: "Diálogos, console e animações usam o que o navegador já oferece: dialog, CSS e poucas linhas de código próprio. Não há biblioteca de animação.",
    },
    {
      title: "O jogo é código",
      body: "O treino de mira não baixa nenhum modelo, imagem ou som. As armas são perfis extrudados no Three.js, as skins são desenhadas em canvas e o tiro é sintetizado na hora. O 3D só carrega quando você chega perto dele.",
    },
    {
      title: "As demonstrações são o react-menu",
      body: "Na página do react-menu, a fila da cozinha e o pedido em rede ruim rodam a mesma lógica que está no sistema.",
    },
    {
      title: "O mapa se atualiza sozinho",
      body: "Uma vez por dia o servidor lê a página pública do meu GitHub. Se ela falhar ou mudar de formato, entra a cópia que está no repositório.",
    },
    {
      title: "Visitas sem cookies",
      body: "Conto as visitas com o Cloudflare Web Analytics, que não usa cookies nem guarda nada no seu navegador. Por isso não há aviso para fechar.",
    },
    {
      title: "Movimento é opcional",
      body: "Com movimento reduzido no sistema, nada anima. Para o resto das pessoas, há um botão de pausa na home.",
    },
    {
      title: "Testado como produto",
      body: "Os testes abrem cada página nos dois idiomas e nos dois temas, conferem acessibilidade com o axe e falham com qualquer aviso no console. Trouxe essa regra do react-menu.",
    },
  ],
};
