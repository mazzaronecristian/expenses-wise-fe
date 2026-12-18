# API Expenses Wise — guida per il frontend

## Convenzioni

- URL locale: `http://localhost:8080`. L'URL degli altri ambienti dipende dalla distribuzione.
- Le richieste con body usano JSON e `Content-Type: application/json`. I body sono limitati a 1 MiB; campi sconosciuti o JSON non valido vengono rifiutati.
- Gli importi sono **interi in centesimi di euro**: `4500` significa €45,00. Le date sono stringhe `YYYY-MM-DD`, senza ora o fuso orario.
- Salvo registrazione e login, inviare `Authorization: Bearer <access_token>`. Ogni utente accede solo alle proprie spese; una spesa di un altro utente risulta inesistente.
- Il backend non configura CORS: per chiamate browser da un'origine diversa serve un reverse proxy sulla stessa origine o una configurazione CORS nel server/proxy.
- Le risposte `204 No Content` non hanno body: non chiamare `response.json()` su di esse.

## Autenticazione

### Registrazione — `POST /auth/register`

Pubblico. Il body contiene email e password:

```json
{"email":"utente@example.com","password":"password-sicura"}
```

L'email viene ripulita dagli spazi iniziali e finali e convertita in minuscolo; deve essere valida, lunga al massimo 254 byte e univoca. La password deve essere lunga da 8 a 72 byte. Il successo restituisce `201` e l'email normalizzata:

```json
{"email":"utente@example.com"}
```

`400` indica dati non validi; `409` indica email già registrata. La registrazione non restituisce un token: effettuare successivamente il login.

### Login — `POST /auth/login`

Pubblico. Inviare lo stesso formato di body della registrazione. Risposta `200`:

```json
{"access_token":"<JWT>","token_type":"Bearer","expires_in":3600}
```

`expires_in` è espresso in secondi. Dati non validi restituiscono `400`; credenziali errate restituiscono `401`. Il token dura un'ora. Alla scadenza, o quando una richiesta protetta risponde `401`, richiedere nuovamente il login. Non esistono endpoint di refresh o logout: il logout del client elimina il token memorizzato localmente, ma il token già emesso rimane valido fino alla scadenza. In produzione usare HTTPS e proteggere il token dall'accesso di codice non attendibile.

## Modello spesa

Esempio di risposta:

```json
{
  "id": "d3e018d1-1f93-4f69-9f4d-6dca3f28241e",
  "description": "Regalo mamma",
  "amount": 4500,
  "date": "2026-12-18",
  "category": "Altro",
  "avoidable": true,
  "splitMode": "equal",
  "shares": [
    {"id":"anna","name":"Anna","amount":1500,"received":false},
    {"id":"luca","name":"Luca","amount":1500,"received":false}
  ]
}
```

| Campo | Tipo e vincoli |
| --- | --- |
| `id` | Stringa generata dal server. Non inviarla in creazione; in modifica può essere omessa oppure deve coincidere con quella nell'URL. |
| `description` | Stringa non vuota, massimo 500 caratteri dopo la rimozione degli spazi esterni. |
| `amount` | Intero positivo in centesimi, massimo `9007199254740991`. |
| `date` | Data valida nel formato `YYYY-MM-DD`. |
| `category` | Stringa non vuota, massimo 200 caratteri dopo la rimozione degli spazi esterni. |
| `avoidable` | Booleano. |
| `splitMode` | `null` per una spesa personale, `"equal"` o `"exact"` per una spesa condivisa. |
| `shares` | Array vuoto per spesa personale; da 1 a 99 quote per spesa condivisa. |
| `shares[].id` | Stringa non vuota, fornita dal client e univoca nella spesa, massimo 200 byte dopo la rimozione degli spazi esterni. |
| `shares[].name` | Stringa, anche vuota, massimo 200 caratteri. |
| `shares[].amount` | Intero positivo in centesimi. La somma delle quote non può superare `amount`. |
| `shares[].received` | Booleano: `false` alla creazione; usare PATCH per cambiare lo stato. |

Per `equal`, dividere l'importo tra il proprietario e tutte le quote. I centesimi residui sono assegnati prima al proprietario e poi alle quote nell'ordine dell'array. Per esempio, con `amount: 101` e due quote, la quota personale è 34 e le due quote sono rispettivamente 34 e 33. In `exact` il client specifica gli importi delle quote; la quota personale è la differenza rispetto al totale.

## Endpoint spese

Tutti richiedono il token. `{id}` è l'ID della spesa; `{shareId}` è l'ID di una quota, da codificare come segmento URL.

| Metodo e percorso | Body | Risposta di successo |
| --- | --- | --- |
| `POST /expenses` | Modello spesa senza `id` | `201`, spesa creata e header `Location: /expenses/{id}`. |
| `GET /expenses` | Nessuno | `200`, array di spese, anche vuoto, ordinato per data decrescente. Nessun filtro o paginazione. |
| `GET /expenses/{id}` | Nessuno | `200`, spesa richiesta. |
| `PUT /expenses/{id}` | Modello spesa completo | `200`, spesa aggiornata. È una sostituzione, non una modifica parziale. |
| `DELETE /expenses/{id}` | Nessuno | `204`, senza body. |
| `PATCH /expenses/{id}/shares/{shareId}` | `{"received":true}` oppure `{"received":false}` | `204`, senza body. |

Nella creazione tutte le quote devono avere `received: false`. Se almeno una quota è ricevuta, PUT può cambiare descrizione, data, categoria e `avoidable`, ma deve mantenere invariati importo, modalità, quote e relativo ordine. Per cambiare questi dati, annullare prima tutti i rimborsi tramite PATCH. Una modifica concorrente può restituire `409`: rileggere la spesa e riprovare dopo aver gestito il conflitto.

## Errori

Gli errori applicativi sono JSON nel formato `{"error":"messaggio"}`. I messaggi sono in inglese e possono variare: usare principalmente lo status HTTP per il comportamento del client. Errori di routing HTTP, come percorso o metodo non riconosciuto, possono avere un formato diverso.

| Status | Significato e gestione |
| --- | --- |
| `400` | Body o dati non validi; correggere i campi. |
| `401` | Credenziali errate oppure token mancante, scaduto o non valido; richiedere il login. |
| `404` | Spesa o quota non trovata, anche se appartiene a un altro utente. |
| `409` | Email duplicata, modifica di una ripartizione bloccata o conflitto concorrente. |
| `500` | Errore interno; mostrare un messaggio generico e permettere di riprovare. |

## Esempio JavaScript

```js
const baseUrl = 'http://localhost:8080';

async function api(path, { token, body, ...options } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error ?? `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}

const session = await api('/auth/login', {
  method: 'POST',
  body: { email: 'utente@example.com', password: 'password-sicura' },
});
const expenses = await api('/expenses', { token: session.access_token });
```
