claude --dangerously-skip-permissions

## Renomear uma sessão é 

```
/rename <nome-sessao>
```

## Ferramentas Citadas

# Tradicionais
* [Figma](https://www.figma.com/)
* [Sketch](https://www.sketch.com/)

# AI native (IA é o centro da ferramenta)
* [Paper design](https://paper.design/)
* [Pencil Dev](https://www.pen.dev/)
* [Google Stitch](https://stitch.google.com/)
* [Claude Design](https://claude.ai/design)
* [Magic Patterns](https://www.magicpatterns.com/)

* [UX Pilot](https://uxpilot.ai/): Ferramenta para dar um start no design. Voce passa um prompt qualquer, um print ou referencias e ela tem uma inteligencia especialista para criar o design

## Instalacao do plugin do Figma

```
claude plugin install figma@claude-plugins-official --scope project
```

Trabalhando com o figma desktop você vai adicionar o json abaixo no .mcp.json

```
"figma": {
  "type": "http",
  "url": "http://127.0.0.1:3845/mcp"
}
```

## Design

Ele criou o design no UX Pilot e depois usando o plugin no figma, ele importou o design inicial para o Figma.

## Plugins no Figma

UX Pilot: AI UI Generator, Design System & ...

## Leitura complementar

design-system-pillars.md
design-system-ai-implementable.md

[Design Tokens](https://www.designtokens.org/): Padrões de mercado
[Material Design](https://m3.material.io/): Design System da google

## Criando o projeto

A criação do projeto ele resolveu fazer usando o comando do next mesmo e renomeou o AGENTS.md para CLAUDE.md.

```
npm create-next-app
```

## Iniciando a implementação sem skills

```
quero puxar os tokens de design do figma para o globals.css, o link do figma é este https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=0-1&p=f&m=dev
```
OBS: Modelo Opus com mais esforço

No caso dele, o resultado final nao colocou o thema light e pegou apenas o dark. Então ele colocou o seguinte prompt

```
mas lá no figma eu tenho os temas light e dark, porque você fez esta implementacao sem considerar outros temas.
```

por isso temos a skill /figma:figma-implement-deign: orienta como usar as tools calss de forma correta 

use_figma = serve para debug, escrever, consultar e deveria ter sido utilizada

Foi gerado a branch feature/get-tokens-without-skills com a demonstração de como fica fazendo sem skills.

## Auditoria de tokens

Skill: figma-audit-tokens

```
/figma-audit-tokens https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=87-8725&p=f&m=dev
```

Após a criação do figma-audit.json ele executou a skill figma-apply-tokens-tailwind-v4. 
OBS: Se o projeto tiver outra versão ou usar outro framework, basta solicitar para a IA fazer os ajustres necessários de acordo com o framework utilizado.

```
/figma-apply-tokens-tailwind-v4
```

OBS: Essa skill pra funcionar precisa de codigo python

Apos a execução da skill ele rodou o seguinte prompt

```
destes styles que não corresponderam, eu quero criar variaveis usando os prefixos do tailwind em que já é gerado classes para usarmos diretamente nas páginas.
```

Após ele rodou o figma audit novamente

```
/figma-audit-tokens
```

A ideia pos execução é que no figma-audit, o items fique vazio e o figma_styles sempre tenha.

Mesmo a IA falando que não precisava rodar o figma apply, ele rodou

```
/figma-apply-tokens-tailwind-v4
```

## Implementando o design

Após todo o passo de auditoria de tokens, ele pediu para a IA implementar o design usando a skill /figma:figma-implement-design a tela da url <url-figma-da-tela-em-questao>


exemplo:
```
/figma:figma-implement-design a tela da url https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=138-179&m=dev
```

porem, essa skill foi substituida pela skill figma-design-to-code
```
/figma:figma-design-to-code a tela da url https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=138-179&m=dev
```

## Instalacao do shadcn

```
npx shadcn@latest init
```

## Correção do globals pos instalação do shadcn

Ao instalar o shadcn, a instalação mudou o globals.css e então ele teve que fazer a sincronizacao do globals com o Figma, para isso ele executou o prompt abaixo:

```
depois da instalação do shadcn, ele modificou o globals.css, alterando valores de variáveis de hex para o oklch.
eu quero manter o hex nas variáveis, os valores já existentes e para novas variáveis adicionadas, manter o hex também.
quero que você mantenha o @media do dark e não deixa o .dark adicionado.
o :root e @media/dark precisam estar sincronizados, então faça uma auditoria para não acontecer drift entre os temas.
identifique possíveis discrepâncias na nova configuração do globals.css e faça um relatório de tudo
```

Após ele colocou esse prompt

```
prepare uma listagem de coisas que deveriam ser corrigidas
```

```
faça as correções sugeridas
```

```
restou mais alguma coisa
```

OBS: A IA criou a branch  bugfix/shadcn-theme-tokens somente com essas correções

## Correção do link no figma

```
eu quero adicionar um range de blue nos primitivos do figma e não teríamos mais a cor link e link-dark, mas no theme light e dark, pegando do mesmo hex do range.
```

Após rodar o prompt acima a IA deu os valores para ele copiar e colocar no figma. Então, ele pegou o link do figma e pediu pra IA aplicar com esse prompt

```
<url-figma> aqui está o link, aplique as mudanças no design
```

```
a mudança precisa ser feitas em variaveis nos primitivos e também no tema light e dark la
```

```
/figma-audit-tokens
```

## Implementando os botões

```
/figma:figma-design-to-code https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=101-126&m=dev use tudo já existente no globals.css que já está sincronizado com o figma para implementar o button que está em button.tsx
```

## Criando as regras de design system

```
/figma-create-design-system-rules para o projeto next-frontend
```

A skill acima foi depreciada e agora é um mcp

```
/mcp__plugin_figma_figma__create_design_system_rules para o projeto next-frontend
```

No caso dele, a skill mexeu no claude.md e colocou informações sobre os icons e então ele colocou o prompt pra ajustar a informação do icons.

```
quero fazer uma melhoria para o @next-frontend/CLAUDE.md.
A parte de icons, não estamos utilizando lucide, serão ícones personalizados svg sem biblioteca externa e os ícones estarão dentro de components/ui/icons
```

No meu caso, ele não mexeu no claude.md pois ele disse que o npm run dev mexe nos blocos do arquivo e então ele criou a rule nextjs-design-system.md que ficou bem diferente do CLAUDE.md dele então usei esse prompt

```
quero fazer uma melhoria para na rule @../.claude/rules/nextjs-design-system.md.
A parte de icons serão utilizados icones personalizados svg sem biblioteca externa e os ícones estarão dentro de components/ui/icons
```

```
eu acho que este arquivo está muito grande, poderiamos resumi-lo mantendo a mesma qualidade, faça uma analise disso
```
Modo: Plan

Após a execução ele gerou o arquivo frontend-backlog.md e modificou a rule nextjs-design-system.

## Reimplementando o login

Ele excluiu o login e mandou reimplementar

```
/figma:figma-design-to-code https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=143-2265&m=dev
```

Apos a execução ele notou que a tela ficou um pouco diferente do design system do figma e então ele colocou o prompt abaixo:

```
/figma:figma-design-to-code https://www.figma.com/design/02fSFvFOPB2bI5sJr5KAce/FC-Tube?node-id=143-2265&m=dev
  implemente pegue os primitivos do shadcn e veja se eles estao condizentes com o figma e faca as modificacoes
  necessarias
```  

Depois dos ajustes feitos pela IA ele deu esse prompt

```
eu quero adicionar no@../.claude/rules/nextjs-design-system.md que toda vez que um primitivo do shadcn for instalado e tiver um correspondente no figma este precisa ser atualizado para estar condizente com o figma
```

## Preparacao do ambiente para o workflow

foi adicionado a pasta /.claude/agents e várias skills. 

Apos, ele digitou o prompt abaixo pra padronizar as TDs

```
dado o que existe no
  @.claude/skills/research/SKILL.md quero adaptar os TD
  existentes para o formato que a SKILL gerada depois
  das mudancas que fizemos nela. Analise como a SKILL
  gera as TD, rastreie as mudancas nos TDs existentes e
  gere as alteracoes
```
Modo: Plan

## Adaptando as skills de planejamento

```
dado o que existe as skills plan-* (não considerar plan-phase e implement-phase) e /cimplement, quero adaptar 2 fases já desenvolvidas para o novo formato de como as skills trabalham para gerar as fases e seus arquivos. Analise as skills, rastreie as mudanças e gere as alterações.
```
Modo: Plan

## Planejamento da documentação da api rest

Foi criado a branch feature/openapi-docs-nestjs

```
/decide implementar a doc openapi no projeto nest.js
```

No caso dele a documentação não havia sido gerado, no meu caso a IA gerou como TD-28

Depois de executado ele rodou 

```
/research openapi-docs-nestjs
```

```
/plan-context openapi-docs-nestjs
```

Durante a execução do /plan-context ele fez a pergunta referente a UI, como ainda não foi implementado nada de UI foi respondido o seguinte:

```
isto é apenas uma documentação de api que vai gerar o json, não tem telas e nem frontend
```

Apos a criação dos documentos, ele rodou o prompt:

```
/plan-validate openapi-docs-nestjs
```

e depois:

```
/plan-resolve openapi-docs-nestjs
```

e depois ele rodou mais uma vez o validate

```
/plan-validate openapi-docs-nestjs
```

OBS: Como durante o meu desenvolvimento eu devo ter escolhido pra implementar o swagger e gerou a TD-28, os meus resultados foram bem diferentes do professor porem, executando os comandos percebi que os arquivos foram sendo criados conforme esperado porem devem ter ficados com um resultado diferente.

Finalizado toda essa parte, ele partiu pra implementação da api

```
/plan-build openapi-docs-nestjs
```

## Implementação do planejamento

Apos a execução, ele mudou o modelo pro Sonnet com effort default e executou o prompt abaixo

```
/implement openapi-docs-nestjs
```
Model: Sonnet

Agora aqui é o mesmo ciclo de implementação que usamos no backend onde a cada parada a gente pede para simplificar /simplify depois compactamos a janela de contexto e seguindos para o proximo passo da implementação até a finalização.

OBS: Foi gerada a branch feature/openapi-docs-nestjs com toda a implementação da openapi.

Após a implementação, notou-se que na api não veio detalhes de parametros de entrada e saida das apis. Então, ele iniciou o ciclo com o /decide

```
/decide a integração do openapi com o nestjs foi feita porem, o openapi.json gerado foi generico, ele não tem detalhes dos paraemtros das requests, dados retornados na resposta, erros, status code e etc. Eu quero fazer esta adaptacao.
```
Model: Opus com reforco medium

```
/plan-context task-openapi-docs-nestjs
```

```
/plan-validate task-openapi-docs-nestjs
```

No caso do professor, apos finalizar ele partiu para o /plan-build com o prompt abaixo

```
/plan-build task-open-api-docs-nestjs, o planejamento já existe e já foi implementado, mas tivemos uma mudança no contexto que deve gerar nos SI no planejamento existente, faça isto.
```

No meu caso, como havia o swagger, ele fez diversas outras perguntas e pediu pra executar outros procedimentos.

```
/implement openapi-docs-nestjs
```
Model: Sonnet


## Criando o CLAUDE.md do projeto next-front

Foi criado a branch feature/dockerize-next-frontend

```
/init quero atualizar o @next-frontend/CLAUDE.md mas ele já tem muitas coisas do projeto Next.js e design system. Queria adicionar informações de ambiente, execução e arquitetura como o @nestjs-project/CLAUDE.md, vamos planejar isso
```
Model: Opus em modo planejamento

## Copiando as rules nestjs-controllers e nestjs-dtos

Durante a explicação ele falou que fez uns prompts de alteração do controller e do dtos como ele não mostrou muita coisa eu copie os 2 arquivos do projeto dele.

## Colocando instruções de testes no CLAUDE.md

Foi gerado a branch docs/next-frontend-testing-decisions

```
/ init quero atualizar o claude.md no next-frontend para decisão de testes.
para os testes e2e usaremos playwright, para testes de unit e integração das páginas,componentes e outros artefatos usaremos vitest, mas para o bff (route handlers) do next.js, não criaremos testes apontando para a api real do nestjs, teremos uma api fake local
feita com msw e msw handlers usando msw/node, então podemos fazer estes testes usando o
vitest apenas chamando a função route handlers diretamente (serão testes de
integração).

todos os testes de unit e integração ficarão em pastas __tests__ perto do artefato
que testam, já os e2e ficarão perto na pasta tests na raiz do next-frontend.

dado a estrutura que já temos no claude.md, analise as mudanças nas seções
existentes e também as novas seções que devem ser criadas.
```

## Gerando a skill de testing do next

```
/generate-test-guide do next-frontend
```
Model: Opus

## Configurando a base do sistema frontend

```
/decide quero adicionar uma base configuração no next-frontend para organizar variáveis de ambiente tipo como fizemos com o nestjs-project

quero integrar o openapi com o next-frontend, permitindo que o next-frontend trabalhe fortemente tipado nas chamadas http do bff (route-handler) para o nest.js e também tipar as chamadas dos componentes para o bff.

quero criar toda a base do msw, handlers e pilares para permitir que cada fase seja incluído as partes pertinentes da api fake e os testes no front-end possam ter a mesma experiência de fazer as chamadas para api do nestjs.
```
Model: Opus

Apos o comando, o claude foi me conduzindo a uma série de perguntas e solicitando que eu executa-se comandos como /plan-context <alguma coisa>, /plan-validate <alguma coisa>, 
/plan-build <alguma coisa>, etc.

Depois de implementado a parte de configuração, ele recuperou a sessão e pegou o research que a IA falou pra ele fazer na proxima fase e colocou a exata instrução que ela mandou e foi repetindo o ciclo.

No caso dele, ele usou o prompt

```
/research a decisão recem criada tem que mencionar que nós vamos pegar uma copia do openapi.json do nestjs-project, ou seja, vamos usar o arquivo local, porque estamos usando Docker. Faça as mudanças
```

O prompt acima são coisas que eu como projetor do projeto estou pegando coisas que a IA não está pegando.

Neste ponto eu parei o desenvolvimento do repositorio e segui olhando apenas o que estava sendo feito pelo professor.

A branch feature/main tem todo o progresso ate aqui.

## Prompts usados durante a interaçaõ do professor

```
> analise alguns trechos no claude.md, porque parece que poderíamos criar .claude/rules para
> estas instruções, no claude.md só queremos o que é de escopo geral do projeto.
> cuidado, porque só vira .claude/rules para instruções quando o agente lê ou escreve
> arquivos que batem com paths, se a instrução é um guia geral do projeto, deve permanecer
> no claude.md. então analise com cuidado e me pergunte antes de definir.

por exemplo: linha 355 deveria continuar é uma instrução global, já a linha 356 é uma
instrução de código, afeta quando estiver escrevendo um código
da linha 158-166 são formatos dos testes, é uma decisão global, já 171 seria de rules
a parte do "Required Figma-to-Code Flow" é uma decisão global de como implementar, fica
no claude.md, "Figma Assets" a mesma coisa
a parte dos types.gen.ts e contracts.ts pode ficar uma parte no claude.md por informação
de uma decisão que guia o contrato de frontend com bff e com o nestjs, mas detalhes pode
ficar em .claude/rules

então, este é o padrão que você vai analisar, se afeta leitura e escrita do arquivo é
.claude/rules, se é uma decisão geral do projeto, é claude.md
```

Com esse prompt ele gerou alguns arquivos de rules

A ideia era separar o que era regra geral de regras de implementação por isso ele deu exemplos do que deve e do que não deve ficar no claude.md

## Criando arquivo de decisões tecnicas das telas da fase 02

```
/screen-inventory da fase 02 somente frontend
```

Esse comando caiu em uma trava das skills que ele disse que "não consigo prosseguir - falta o pré requisito canonico para inventaria telas da fase 02" e então ele pediu pra rodar o /research da fase 02 somente frontend.

Essa trava foi adicionada para que a IA tenha mais contexto

## Criando inventario 

Ele colocou no CLAUDE.md Em File key a key do figma para não precisar passar o link sempre e colocou o nome dos frames para o claude conseguir identificar.

![Figma file structure & keys](<.resources/figma file structure & keys.png>)


Ai sim ele usou o prompt

```
/screen-inventory da fase 02 somente frontend
```

Depois
```
/plan-context da fase 02 de frontend
```

Depois
```
/plan-validate da fase 02 de frontend
```

Depois
```
/plan-resolve da fase 02 de frontend
```

O resolve identificou um gap e pediu pra rodar 

```
/research contract-sync
```

Ele abriu um novo claude code e rodou o comando de research. O resultado ele copie e voltou pra outra instancia do claude e colocou esse prompt:

```
dado o que você disse, eu rodei o /research conforme recomendado "<colou o resultado do /research>"
```

O que a IA orientou, ele foi fazendo então ele rodou o /plan-context com um texto q a IA deixou

Importante: Quando o sistema vai evoluindo é importante revalidar as skills. Ele revalidou as skills de teste e mandou regerá-la pra poder atualziar com base nas decisões do projeto

Depois ele rodou o 

```
/plan-build fase 02 de frontend
```

## Planejamento da skill e2e

Ele adicionou uma skill nova chamada plan-test-specs

```
/plan-test-specs fase 02 de frontend
```

Ele instalou a skill do playwright-cli

## Implementação da fase 02 de frontend

```
/implement phase-02-auth-frontend, vamos começar ajustando msw o que estiver faltando configurar no projeto e tambem o playwright com e2e 
```
Model: Sonnet


Ele pediu pra rodar automaticamente até o step 02.10.00, quando chegou nesse step, a IA parou e ele trocou o modelo pro Opus, limpou a sessão e colocou o prompt

```
/implement phase-02-auth-frontend
```
Model: Opus


