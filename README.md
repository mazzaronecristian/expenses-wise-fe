# expenses-wise

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

Il frontend usa le API delle spese tramite il proxy Vite `/api`, inoltrato per
default a `http://localhost:8080`. Per cambiare destinazione, impostare la
variabile d'ambiente `PROXY_TARGET`, anche in un file `.env.local`, ad esempio:

```sh
PROXY_TARGET=http://localhost:3000
```

Riavviare Vite dopo aver modificato la variabile. Avviare il backend e MongoDB seguendo
`src/services/documentazioneApi.md`.

### Deploy su Vercel

Importare il progetto su Vercel e impostare `PROXY_TARGET` nelle variabili
d'ambiente del progetto con l'URL pubblico del backend, per esempio
`https://api.example.com`, senza barra finale. Il backend deve essere raggiungibile da Vercel:
`localhost` indica il server di Vercel, non il computer locale. La configurazione
inoltra `/api/*` al backend rimuovendo il prefisso `/api` e supporta le rotte
del frontend. Dopo aver cambiato la variabile, eseguire un nuovo deploy.

Su altri hosting configurare il server web in modo equivalente.

Le spese vengono lette e salvate sul server; il precedente archivio locale non
viene importato. Le categorie sono ricavate dalle spese salvate: una nuova
categoria resta disponibile dopo il ricaricamento quando è usata da una spesa.

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

### Autenticazione

Registrati o accedi con email e password. Il JWT e la sua scadenza sono conservati nel `localStorage` del browser; la password non viene memorizzata. Il logout elimina la sessione locale. Alla scadenza del token o quando il server lo rifiuta, è necessario accedere nuovamente. Il backend non prevede refresh o revoca del token. In produzione usare HTTPS e inoltrare `/api` al backend sulla stessa origine.
