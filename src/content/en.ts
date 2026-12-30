import { projects, site } from "@/lib/site";
import type { LocaleContent } from "./types";

export const en: LocaleContent = {
  jobs: [
    {
      company: "Quaestum Consultoria Empresarial",
      short: "Quaestum",
      years: "since 2023",
      role: "Web developer",
      period: "Oct 2023 to now",
      summary: "Full stack applications, from the interface to business rules and integrations.",
      highlights: [
        "Event management system: bookings, registrations and check-in.",
        "Payment gateway and other third-party integrations.",
        "REST APIs with authentication and access control.",
        "RPA bots in Python that download bills from portals and enter them in the ERP.",
      ],
    },
    {
      company: "Fale Alto",
      short: "Fale Alto",
      years: "2022 to 2023",
      role: "Web developer",
      period: "Nov 2022 to Oct 2023",
      summary: "Websites and landing pages, from the first client call to maintenance.",
      highlights: [
        "Responsive pages in React and WordPress themes.",
        "Page metrics analysis to find what to improve.",
        "Internal automations that took repetitive work off the team.",
      ],
    },
    {
      company: "CERO Imagem Digital",
      short: "CERO Imagem",
      years: "2021 to 2022",
      role: "IT intern",
      period: "Sep 2021 to Sep 2022",
      summary: "Support, networks and servers. It is where I started automating whatever I could.",
      highlights: [],
    },
  ],
  education: [
    { course: "Software Engineering", school: "Universidade Cruzeiro do Sul", period: "2025 to 2029" },
    { course: "IT technical degree", school: "Instituto Federal Fluminense", period: "2021 to 2023" },
  ],
  resume: {
    title: "resume",
    place: "Brasília, Brazil",
    summary:
      "Full stack developer, on the web since 2022. I work with React, Node.js, TypeScript and SQL, from the interface to business rules and integrations. I created react-menu, an ordering system in use at my family's pastel cart, with charges sent straight to the card machine.",
    projectsTitle: "Projects",
    projects: [
      {
        name: "react-menu",
        what: "Menu, orders, kitchen, inventory and payments for restaurants",
        points: [
          "In use at JJ Pastéis, a beach food cart: over 2,500 orders in a month and a half, with payments integrated with the card machine.",
          "The kitchen batches identical pastries without leaving the oldest order behind.",
          "A bad connection never duplicates an order: every write carries an idempotency key.",
          "On WhatsApp, the AI fills the cart, the API sets the price and only the customer confirms.",
        ],
        stack: "TypeScript, Next.js, AdonisJS, PostgreSQL, Redis and Docker",
        href: projects.reactMenu,
      },
      {
        name: "Recibo Livre",
        what: "Turns a PDF proof of payment into a receipt ready to sign",
        points: ["Reads the PDF in the browser itself, with nothing sent to a server."],
        stack: "TypeScript and Next.js",
        href: projects.recibo.repo,
      },
      {
        name: "nsantos.dev",
        what: "My portfolio, with a 3D aim trainer",
        points: ["Automated tests in both languages and both themes, with accessibility checks."],
        stack: "TypeScript, Next.js, Three.js and Playwright",
        href: site.repo,
      },
    ],
    educationTitle: "Education and languages",
    languagesTitle: "Languages",
    languages: "Native Portuguese. Intermediate to advanced English.",
  },
  screens: [
    {
      image: "menu",
      tab: "Menu",
      alt: "JJ Pastéis menu, with the photo of the tents on the beach and the simple pastéis.",
    },
    {
      image: "pos",
      tab: "Counter",
      alt: "New order screen, with search, categories and the list of pastéis with photo and price.",
    },
    {
      image: "orders",
      tab: "Orders",
      alt: "Order board with columns for queued, in progress and ready for pickup.",
    },
    {
      image: "kitchen",
      tab: "Kitchen",
      alt: "Kitchen screen: make two cheese pastéis now, with the amount of dough and mozzarella to set aside.",
    },
    {
      image: "inventory",
      tab: "Stock",
      alt: "Stock screen with ingredients, current amounts and buttons for intake, loss and count.",
    },
  ],
  decisions: [
    {
      id: "cozinha",
      title: "Batch identical pastéis without queue-jumping",
      problem:
        "Frying one beef, one cheese and another beef means switching fillings three times. But batching everything identical makes the first customer wait too long.",
      decision:
        "The kitchen always starts from the oldest pastel and pulls identical ones, only up to three orders ahead. It is a tested pure function, and each store picks the limit.",
      discarded: "Strict arrival order (repeats the prep) and unbounded batching (an old order never leaves).",
      cost: "The limit came from testing at the cart: seeing two newer orders leave before the first one felt wrong to whoever was waiting.",
      adr: "0009-orders-kitchen-batching-and-inventory",
      adrNumber: "0009",
    },
    {
      id: "rede",
      title: "The beach signal drops, the order is not duplicated",
      problem:
        "The order reached the API, but the response got lost on the way back. Retrying created two orders. Not retrying left everyone guessing.",
      decision:
        "Every write carries an idempotency key. If the same key comes back, the API replays the response instead of the action. For orders, the key is also unique in the database.",
      discarded: "Guessing duplicates by customer and time: it would break people who order the same pastel twice on purpose.",
      cost: "Redis became required, and every new endpoint has to be safe to repeat.",
      adr: "0013-idempotent-writes",
      adrNumber: "0013",
    },
    {
      id: "tempo-real",
      title: "Realtime is a hint, not data",
      problem: "If the kitchen screen needs the event to know the order, a lost event becomes a forgotten pastel.",
      decision:
        "The event only says that something changed. The screen fetches the state over HTTP, and fetches again when the connection is back.",
      discarded: "Socket.IO, a second channel to maintain and secure for traffic that only goes one way.",
      cost: "One more request per change. In return, a lost event never leaves a stale screen.",
      adr: "0004-realtime-with-transmit-sse",
      adrNumber: "0004",
    },
    {
      id: "maquininha",
      title: "The card machine already knows the amount",
      problem: "Typing the total from the screen into the card machine is slow and error-prone. And the payment never came back to the system.",
      decision:
        "The counter sends the charge to the machine and waits for its answer. If the payment notice never arrives, a job checks each charge after its deadline.",
      discarded: "Trusting the webhook alone: on a bad network, an approval would vanish.",
      cost: "Paid twice? The system works out which payment counted and refunds the other.",
      adr: "0020-mercado-pago-point",
      adrNumber: "0020",
    },
    {
      id: "whatsapp",
      title: "The AI fills the cart, the customer confirms",
      problem: "Many people order by text or voice message. A language model understands the order, but it can also get it wrong.",
      decision:
        "The AI only has tools to change the cart. The API sets the price, and the order only exists once the customer taps Confirm.",
      discarded: "Giving the AI a tool that places orders, and WhatsApp's native catalog, which has no add-ons.",
      cost: "One more tap for the customer, in exchange for zero made-up orders.",
      adr: "0030-whatsapp-attendant",
      adrNumber: "0030",
    },
  ],
  colophon: [
    {
      title: "A calm home",
      body: "The first screen fits a computer whole. Anything big opens only when you ask: each card grows into its own page while the home moves closer, and you can change your mind halfway.",
    },
    {
      title: "Few dependencies",
      body: "Dialogs, console and animations use what the browser already offers: dialog, CSS and a few lines of my own code. There is no animation library.",
    },
    {
      title: "The game is code",
      body: "The aim trainer downloads no models, images or sounds. The guns are made of extruded profiles in Three.js, the skins are drawn on canvas and the shot is synthesized on the spot. The 3D only loads when you get close to it.",
    },
    {
      title: "The demos are react-menu",
      body: "On the react-menu page, the kitchen queue and the bad network order run the same logic as the system itself.",
    },
    {
      title: "The map updates itself",
      body: "Once a day the server reads my public GitHub page. If it fails or changes format, the copy in the repository takes over.",
    },
    {
      title: "Visits without cookies",
      body: "I count visits with Cloudflare Web Analytics, which uses no cookies and stores nothing in your browser. That is why there is no banner to close.",
    },
    {
      title: "Motion is optional",
      body: "With reduced motion on, nothing animates. For everyone else, the home page has a pause button.",
    },
    {
      title: "Tested like a product",
      body: "The tests open every page in both languages and both themes, check accessibility with axe and fail on any console warning. I brought that rule from react-menu.",
    },
  ],
};
