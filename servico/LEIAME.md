# Serviço de encontro

Dois aparelhos não têm como se achar sozinhos na internet. Este serviço apresenta um ao outro e, se a conexão direta não abrir, repassa os recados. Usam ele o lago em "Duas janelas", a "Lanterna", o "Piano a dois", o "Teatro de sombras", o "Telefone de lata", o "Pingue-pongue no escuro", os "Vaga-lumes", a "Chamada desenhada", "Mesmo vidro", os "Grilos" e o "Farol". A "Fogueira" também mora aqui, com regras próprias: veja [A Fogueira](#a-fogueira).

Ele guarda só na memória: salas com dois lugares, por no máximo duas horas. Só os Vaga-lumes aceitam até seis aparelhos por sala; a lista de quem aceita mais de dois fica em `src/lab/link/protocol.ts`. Não registra conteúdo, códigos nem endereços.

| Porta | Para quê | Quem alcança |
| --- | --- | --- |
| 3004/tcp | WebSocket e verificação de saúde | só o nginx, no próprio servidor |
| 3478/udp | STUN: diz a cada aparelho o endereço com que ele aparece na internet | a internet |

## Instalar

O site não muda em nenhum passo. Os comandos são na VPS, na pasta do portfólio, depois de publicada uma versão que já tenha estes arquivos.

1. Abra a porta **3478/udp**. Se houver um Firewall no painel da Hetzner, ele precisa de uma regra de entrada: UDP, porta 3478, de qualquer origem. O Docker abre a porta por conta própria no servidor, mesmo com o `ufw` ligado.

2. Suba o serviço e confira a saúde. Deve responder `ok`.

   ```sh
   docker compose -f docker-compose.encontro.yml up -d
   curl http://127.0.0.1:3004/encontro/saude
   ```

3. Guarde uma cópia da configuração do nginx. O caminho abaixo é o do comentário em `deploy/nginx.nsantos.dev.conf`; confirme o nome com `ls /etc/nginx/sites-enabled`.

   ```sh
   sudo cp /etc/nginx/sites-available/nsantos.dev ~/nsantos.dev.antes-do-encontro
   ```

4. Cole o bloco de `deploy/nginx.encontro.conf` dentro do `server` que tem `listen 443`, antes do `location /`. Teste antes de recarregar: com erro, o `-t` avisa e nada muda.

   ```sh
   sudo nginx -t && sudo systemctl reload nginx
   curl https://nsantos.dev/encontro/saude
   ```

5. Abra `https://nsantos.dev/lab/duas-janelas?diagnostico=1` em dois aparelhos. O painel diz se a conexão é direta ou pela VPS.

## Atualizar

O deploy do site não mexe neste serviço. Ele só precisa de atualização quando algo em `servico/`, em `src/lab/link/protocol.ts` ou em `src/lab/fire/protocol.ts` mudar:

```sh
docker compose -f docker-compose.encontro.yml pull
docker compose -f docker-compose.encontro.yml up -d
```

Quem estiver conectado pela VPS nessa hora volta sozinho, em poucos segundos e sem convite novo. Quem estiver na conexão direta nem nota.

O serviço não guarda nada para isso. Cada dupla recebe um segredo que só fica na memória dos dois aparelhos, não está no convite e muda quando entra outra pessoa. Depois de reiniciar, os dois mostram o segredo e a sala renasce com um nome tirado dele. O convite antigo deixa de valer.

### Atualizar junto com o site

O deploy pode subir e atualizar este serviço a cada versão. O usuário do deploy não roda Docker direto, então é preciso autorizar um comando só, uma vez:

1. Crie `/usr/local/sbin/portfolio-encontro`, do root, que entra na pasta do portfólio e roda:

   ```sh
   timeout 180 docker compose -f docker-compose.encontro.yml up -d --pull always
   ```

2. Autorize o usuário do deploy a rodar esse arquivo, sem argumentos, em `/etc/sudoers.d/`.
3. No script de deploy, chame o comando depois da verificação de saúde do site, com `|| echo ...` no fim: uma falha aqui não pode derrubar o deploy.

Para deixar de atualizar junto, apague o comando autorizado e a linha do script.

## A Fogueira

Quem abre `/lab/fogueira` entra em uma roda de até dez pessoas que estão na página naquele momento. Ela usa o endereço `/encontro/fogueira`, que o bloco `location /encontro` do nginx já cobre: nada muda nele.

- **O que passa:** só o lugar na roda e quatro gestos. Um texto não cabe no que o serviço entende, e quem tenta mandar é desligado.
- **O que fica:** nada. Tudo vive na memória e some quando a pessoa sai. Nenhum aparelho vê o endereço de outro.
- **Limites, separados das salas:** 200 pessoas ao todo, 5 por endereço, 40 chegadas por endereço em dez minutos e 16 recados por segundo. Quinze minutos sem gesto, e a faísca sai. Estão em `FIRE_LIMITS`, em `servico/fogueira.ts`.
- **Quanto gasta:** com 30 clientes simulados mexendo sem parar, perto de 3 KB por segundo para cada um e 3% de um núcleo, medidos no computador de casa.

### Desligar só a Fogueira

No `.env` da VPS, acrescente `,sem-fogueira` ao fim de `ENCONTRO_ORIGENS`. Se essa linha não existir, escreva `ENCONTRO_ORIGENS=https://nsantos.dev,https://www.nsantos.dev,sem-fogueira`. Depois, suba o serviço de novo:

```sh
docker compose -f docker-compose.encontro.yml up -d
```

As salas dos outros experimentos continuam. Quem abrir a Fogueira vê o fogo aceso e o aviso de que está sem ligação. Para religar, apague a palavra e repita o comando.

## Desfazer

```sh
sudo cp ~/nsantos.dev.antes-do-encontro /etc/nginx/sites-available/nsantos.dev
sudo nginx -t && sudo systemctl reload nginx
docker compose -f docker-compose.encontro.yml down
```

Feche a porta 3478/udp no painel da Hetzner. O site continua como estava, e "Usar outro aparelho" passa a dizer que não conseguiu falar com o serviço.

A cópia do nginx só serve se nada mais mudou nele desde então. Se mudou, apague à mão o bloco `location /encontro`.

## Testar no computador

```sh
pnpm build
pnpm test:e2e e2e/pond-pair.spec.ts
```

O Playwright sobe o site, o serviço e `servico/porta.ts`, que faz o papel do nginx.
