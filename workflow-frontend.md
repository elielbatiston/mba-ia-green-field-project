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


