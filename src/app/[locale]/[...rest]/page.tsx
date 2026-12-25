import { notFound } from "next/navigation";

/** Endereço desconhecido dentro de um idioma: mostra o `not-found` com o site em volta. */
export default function UnknownPage() {
  notFound();
}
