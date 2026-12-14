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

