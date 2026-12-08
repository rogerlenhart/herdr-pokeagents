# pokeagents: design

Mod pessoal para o Herdr desktop (`herdr-app`) em que cada sessão de agente é um Pokémon capturado, representado por um retrato que muda de expressão conforme o estado do agente.

## Intenção

Um complemento lúdico ao trabalho com agentes, nunca uma distração. O critério que decide os casos em aberto: o mod ajuda a ler o estado dos agentes de relance e só pede atenção quando um agente realmente precisa da pessoa. Tudo que recompensa olhar para a tela, ou que se mexe sem o estado mudar, está fora.

O ponto de partida foi o mod `lntvan166/herdr-pokemon`, instalado e removido no mesmo dia: rico, mas um jogo paralelo (captura com clique, moeda, selvagens passando, batalhas) e com uma segunda lista de agentes duplicando a da sidebar.

## Objetivos

1. Cada agente aparece na lista de Agents da sidebar como o retrato do seu Pokémon.
2. A expressão do retrato acompanha o estado do agente.
3. Quando um agente passa a precisar da pessoa, toca o grito (cry) do Pokémon dele.
4. Cada sessão nova captura um Pokémon por sorteio ponderado por raridade.
5. O Pokémon evolui conforme o tempo que o agente passou trabalhando.
6. Ao fim da sessão, o Pokémon vai para uma coleção que a pessoa abre quando quiser.
7. Cada space corresponde a um local do mundo Pokémon, usado como nome.

## Fora de escopo (não objetivos)

- Captura com interação (clicar, jogar bola, enfraquecer).
- Moeda, loja, itens, missões diárias, raids, rival.
- Pokémon selvagens passando, batalhas.
- Shiny, Alpha, formas alternativas e Megas (só a forma base de cada espécie).
- Retrato no cabeçalho de cada pane (caminho C): fica para uma versão futura.
- Publicar na galeria do Herdr. É de uso pessoal; publicar exigiria rever licenças (ver Restrições).
- Sincronizar coleção entre máquinas.

## Anti-objetivos (falha mesmo que funcione)

- Qualquer movimento ou som sem mudança de estado de agente.
- Qualquer mecânica que incentive abrir sessões à toa ou esticar sessões.
- O grito tocando em situações que não pedem a pessoa (ex.: agente terminou).
- Duas listas dos mesmos agentes na janela.

## Restrições

- **Plataforma:** mods do `herdr-app` são JavaScript sobre gpui-kit (sem DOM, HTML ou Node). Os tipos em `~/.config/herdr-app/gpui-kit.d.ts` e `herdr.d.ts` são a referência, reescritos a cada versão do app. A documentação viva está em `~/.config/herdr-app/AGENTS.md`.
- **O que o app informa sobre agentes** (`agents()` em `herdr.d.ts`): `address`, `space`, `space_name`, `status` (`working`, `blocked`, `done`, `idle`), `since` (quando o estado mudou), `app`, `title`, `focused`. Não há tokens, custo nem resultado da tarefa. Toda métrica de trabalho sai das transições de estado. `done` significa "terminou enquanto você não olhava" e vira `idle` quando a pessoa olha.
- **Som:** `playSound()` só toca MP3. Os gritos da PokeAPI são `.ogg`, então precisam de conversão com `ffmpeg` (presente na máquina).
- **Layouts e mods do Herdr são somente leitura:** são substituídos a cada início do app. Mudanças estruturais exigem duplicar (`layout.clone`, `mod.clone`), e as cópias não recebem mais atualizações do Herdr.
- **Licença da arte:** retratos do PMDCollab são CC BY-NC 4.0, com crédito por retrato (`credits.txt` em cada pasta). Pokémon, nomes e gritos pertencem a Nintendo, Creatures e GAME FREAK. Nenhuma arte ou áudio vai no repositório: tudo é baixado em tempo de uso e guardado em cache local.

## Fontes de dados (verificadas em 2026-12-08)

| Dado | Fonte | Observação |
|---|---|---|
| Retratos com emoção (40×40 PNG) | `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/portrait/{dex4}/{Emoção}.png` | Todos os 1.025 têm `Normal`. Cerca de 72% têm `Worried`, `Joyous`/`Happy`, `Shouting`, `Determined`. |
| Quais emoções cada espécie tem | `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/tracker.json` | A **presença da chave** em `portrait_files` indica que o arquivo existe; o valor booleano não indica isso (testado: chave ausente dá 404). |
| Créditos por retrato | `portrait/{dex4}/credits.txt` | |
| Raridade | PokeAPI `pokemon-species/{id}`: `capture_rate` (3 a 255), `is_legendary`, `is_mythical`, `is_baby`, `evolves_from_species`, `evolution_chain` | Não existe campo "raridade". `habitat` só vem preenchido até a gen III. |
| Linha evolutiva | PokeAPI `evolution-chain/{id}` | Árvore com ramificações (ex.: Eevee). |
| Gritos | `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{id}.ogg` | OGG. |
| Locais | PokeAPI `region` (11) e `location` (1.104; Paldea tem 84) | PokeAPI não tem ginásios nem insígnias. Dados de encontro por local não cobrem a gen IX. |

## Abordagens consideradas

Onde os retratos moram na janela:

- **A. Substituir a lista de Agents por uma própria (escolhida).** Duplicar o mod `sheet-side` (que desenha a sidebar; a lista de agentes é a parte `agents`, em `agents.js`), trocar o ícone de cada agente pelo retrato e apontar o bloco `agents` de um layout próprio para a cópia. A informação fica onde a pessoa já olha, sem duplicação. Custo: a cópia do `sheet-side` deixa de receber melhorias do Herdr.
- **B. Painel separado abaixo da lista atual.** Mais simples, não mexe no `sheet-side`, mas cria duas listas dos mesmos agentes (anti-objetivo).
- **C. Retrato no cabeçalho de cada pane** (duplicar `sheet-pane`). Útil com a tela dividida, mas não dá a visão de todos os agentes. Fica como extra futuro, complementar a A.

A pessoa escolheu A.

## O que foi decidido

### Captura

- **Sessão** = uma execução de agente num terminal: começa quando o agente aparece em `agents()` e termina quando ele some por mais que o período de tolerância (chamada minha 1). `/clear` e conversas novas no mesmo agente não são visíveis ao Herdr e não contam como sessão nova. Chave de armazenamento: `address` mais o instante em que o mod viu a sessão pela primeira vez, porque o Herdr reaproveita os ids de terminal (`t3`, `t7`...) depois de reiniciar o core; um `address` que reaparece depois de encerrado é sessão nova.
- A captura acontece **na primeira vez que a sessão fica `working`**, não quando ela aparece. Uma sessão aberta e fechada sem trabalhar não sorteia nada. A atribuição é persistida, então reabrir a janela não sorteia de novo.
- **Auxiliares não capturam.** Terminais filhos que reportam estado (ex.: disparados com `hc run`, que o `sheet-side` mostra aninhados sob o agente pai) aparecem com o Pokémon do agente pai, e o estado deles alimenta o retrato e o grito do pai. Subagentes internos do Claude Code não viram terminais e não aparecem para o Herdr.
- Acontece sozinha, sem interação.
- **Universo do sorteio:** espécies que são primeiro estágio de sua linha (`evolves_from_species` nulo), o que já inclui as que não evoluem e a maioria dos lendários e míticos. Os poucos lendários que evoluem (Cosmog, Kubfu, Type: Null, Poipole) entram como primeiro estágio e evoluem normalmente.
- **Peso:** `capture_rate`. Um Pokémon com 255 sai cerca de 85 vezes mais que um com 3, o que deixa lendários raros sem regra especial.

### Retrato e expressão

| Estado do agente | Retrato |
|---|---|
| `working` | `Normal` |
| `blocked` (precisa da pessoa) | `Worried`; passa a `Shouting` depois de 10 minutos ainda bloqueado |
| `done` (terminou sem a pessoa olhar) | `Joyous` (ou `Happy` se faltar); volta a `Normal` quando vira `idle` |
| `idle` por muito tempo | `Normal` esmaecido (ver chamadas minhas) |

Espécie sem a emoção pedida usa `Normal`. O retrato só muda quando o estado muda; não há animação contínua.

### Som

- O grito do Pokémon toca uma vez quando o agente (ou um auxiliar dele) entra em `blocked`. Nenhum outro estado toca o grito.
- **Fallback:** se o grito daquela espécie não estiver disponível (download ou conversão falhou), o mod toca o som de `blocked` padrão do Herdr no lugar (MP3 empacotado do app, não o silencioso configurado).

### Evolução

- Métrica: tempo somado em `working` durante a sessão, **contado só enquanto o mod está rodando** (janela aberta, layout próprio ativo). O trecho em andamento ao abrir a janela é recuperado pelo `since`; transições perdidas com a janela fechada ficam perdidas. Escolhido por simplicidade.
- Cortes: 30 minutos para o 2º estágio, 90 minutos para o 3º. São um chute inicial, a calibrar com o uso.
- Linhas ramificadas: o ramo é sorteado no momento da evolução. Métodos dos jogos (pedra, troca, amizade) são ignorados; só conta a ordem da linha.
- A evolução é o único momento com animação além da troca de expressão.

### Coleção

- Quando a sessão acaba, o Pokémon vai para a coleção **se a sessão somou pelo menos 5 minutos em `working`**; abaixo disso, é descartado sem registro. Com isso, abrir sessões à toa não rende nada. Ao entrar, ele leva: espécie e estágio alcançado, local (space) onde foi capturado, tempo total trabalhando, data de captura e de fim.
- A coleção abre como sobreposição, por um atalho e por uma entrada no palette. Nada nela pede atenção por conta própria.

### Spaces

- Cada space corresponde a um local da PokeAPI, fixo e escolhido automaticamente.
- O local é usado como nome, não como filtro de quais Pokémon aparecem.

### Onde fica

- Projeto em `~/Desktop/code/herdr-pokeagents` (este repositório). O mod é instalado copiando para `~/.config/herdr-app/mods/`.
- Layout próprio duplicado do `main`, com o bloco `agents` apontando para a cópia do `sheet-side`. O bloco `spaces` continua usando o `sheet-side` original. O layout `main` não é alterado.

## Chamadas minhas (a pessoa não decidiu; revisar)

1. **Fim de sessão = o `address` some de `agents()`** e continua ausente por um período de tolerância de 10 minutos. Sem isso, uma máquina remota desconectando por um instante mandaria todos os Pokémon dela para a coleção.
2. **Idle longo = 30 minutos em `idle`**, mostrado como `Normal` esmaecido. Não existe retrato de dormindo no PMDCollab (dormir só existe nas animações de corpo, fora do escopo).
3. **Som do próprio Herdr para `blocked`:** trocar por um MP3 silencioso via `settings.json` (`sounds.blocked`), para não tocar junto com o grito. A troca é feita pela instalação e desfeita pela desinstalação, e vale para todos os layouts: em outro layout, agentes bloqueados ficam sem som (aceito pela pessoa). O som de `done` do Herdr fica como está.
4. **Tabela de espécies gerada offline:** um script no repositório consulta a PokeAPI uma vez e gera um JSON com, por espécie, `dex`, nome, `capture_rate`, lendário/mítico e linha evolutiva. Esse JSON (dados, não arte) vai no repositório. Evita cerca de 1.500 chamadas à PokeAPI na primeira execução, que a política de uso dela pede para evitar. Retratos, créditos e gritos são baixados em tempo de uso.
5. **Bebês contam como primeiro estágio** (ex.: Pichu). Sorteio de um bebê evolui normalmente pela linha.
6. **Escolha do local por space:** hash determinístico do id do space sobre a lista de locais de todas as regiões. O nome aparece no cabeçalho do grupo do space na lista de agentes (quando a lista está agrupada por space; ordenada por prioridade, aparece só na ficha da coleção) e na ficha da coleção; o nome do space em si não muda.
7. **Agentes já abertos quando o mod é instalado** seguem a regra normal: capturam ao ficar `working`, contando o tempo de trabalho só a partir daí.
8. **Estado persistido no estado compartilhado do mod** (`shared`/`setShared`, chaves com prefixo do mod). A coleção cresce algumas entradas por dia, o que cabe ali.

## Deixado para quem construir

- Visual exato da linha de agente (tamanho do retrato, posição da barra de evolução, se mostra o nome da espécie).
- Visual da coleção (grade, lista, filtros, ordenação).
- Animação de evolução (curta, sem repetir).
- Estrutura do cache em `~/.config/herdr-app/data/<mod>/` e tratamento de falha de download (retrato faltando cai em placeholder neutro).
- Atalho de teclado da coleção, desde que não conflite com `~/.config/herdr-app/keys.json`.
- Testes da lógica pura (sorteio, evolução, ciclo de vida da sessão) em Node, no padrão de módulos puros que o mod de referência usa.
- Validação com `herdr-app check` e conferência visual com `herdr-app shot`.
