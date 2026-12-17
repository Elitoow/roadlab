# RoadLab

RoadLab é uma ferramenta no navegador para editar pontos de controle de trechos rodoviários sintéticos, verificar a geometria e exportar a malha gerada. O processamento ocorre localmente no navegador.

> Não é software de engenharia rodoviária. Não possui certificação, validação física ou testes de segurança no mundo real. Não há alegação de compatibilidade com Unity, Blender, Unreal, fabricação ou simuladores.

## Executar

A demonstração estática não possui backend nem dependências em tempo de execução. Um servidor local é recomendado porque navegadores restringem módulos ES em endereços `file://`:

```sh
python -m http.server 8000
```

Abra `http://localhost:8000/`. O workflow do GitHub Pages gera uma cópia estática permitida para o subcaminho `/roadlab/`. Ele é manual e ainda não foi publicado a partir desta candidata.

## Funcionalidades

- Editar pontos arrastando-os na vista superior ou alterando coordenadas, elevação, largura e caimento transversal.
- Gerar uma malha contínua da superfície com trechos cúbicos de Hermite e amostragem por distância.
- Exibir a mesma geometria nas vistas sincronizadas superior e em perspectiva, além do perfil longitudinal de elevação.
- Apresentar diagnósticos geométricos amostrados e avisos configuráveis.
- Salvar e reimportar projetos `.roadlab.json` versionados; os buffers derivados são reproduzidos deterministicamente a partir das entradas salvas.
- Exportar geometria válida em GLB 2.0 com posições, normais, UVs, índices, unidades métricas, limites e material PBR neutro.
- Usar cinco presets sintéticos: reta, curva, curvas em S, perfil de subida e largura variável.

A aplicação não se conecta a serviços rodoviários, veículos, ECUs ou telemetria externa. Os exemplos são sintéticos, não são levantamentos topográficos nem dados geográficos.

## Contrato geométrico

A unidade oficial é o metro. A origem é `(0,0,0)`. O sistema é destrógiro: `+X` lateral/direita, `+Y` para cima/elevação e `+Z` à frente, na direção da tangente inicial. Caimento positivo eleva a borda direita em uma reta inicial orientada para `+Z`. Consulte o [contrato geométrico](docs/GEOMETRY_CONTRACT.md).

## Gerar exemplos e executar verificações

Requisitos: Node.js 20+ e Python 3. Instale as ferramentas de teste fixadas no lockfile:

```sh
npm ci
npm run build:examples
npm test
npm run check
npm run build:static
npm run test:e2e:distribution
```

Os 22 testes existentes foram preservados; cinco regressões adicionais cobrem os GLBs de todos os presets. Cada um passa pelo validador glTF Khronos, pelo leitor Python independente e por uma verificação de regeneração JSON determinística. O Playwright abre Chromium real contra a pasta `site/` sob `/roadlab/` e verifica edição geométrica, seleção sincronizada, entradas inválidas, salvar/importar JSON, download de GLB, layout mobile, erros do navegador e requisições externas. As capturas locais reais ficam em [`captures/`](captures/).

Para os cinco presets, o validador Khronos registra zero erros, zero avisos e uma informação `UNUSED_OBJECT` (“This object may be unused.”) sobre UVs não consumidas por um material. As coordenadas UV são mantidas por serem úteis em fluxos posteriores de materiais.

## Estrutura

- `src/core/` — interpolação da estrada, geração de malha e diagnósticos.
- `src/render/` — vistas superior, perspectiva e perfil de elevação.
- `src/ui/` — controles do navegador e coordenação das vistas.
- `src/io/` — JSON do projeto e exportação GLB.
- `examples/` — cinco presets sintéticos de entrada.
- `exports/` — JSONs e GLBs correspondentes.
- `tests/` — testes Node, Playwright e leitor Python independente.
- `docs/` — contrato geométrico, validação, proveniência, segurança, limitações e Pages.

## Limitações

O RoadLab gera apenas segmentos rodoviários. Não inclui cruzamentos, interseções complexas, rotatórias, importação OpenStreetMap, terrenos, física veicular ou integração com Beyond Horizon. As verificações de curva, sobreposição e inclinação são diagnósticos amostrados, não revisões de engenharia baseadas em normas. A perspectiva é uma projeção Canvas leve, não um visualizador CAD. Consulte as [limitações conhecidas](docs/LIMITATIONS.md).

## Proveniência e licença

A implementação, os exemplos sintéticos e os assets do projeto foram desenvolvidos para o RoadLab com assistência do Codex, sob orientação do proprietário. O registro público de proveniência explica seu escopo sem alegar originalidade absoluta linha a linha. Consulte [proveniência](docs/PROVENANCE.md) e os avisos de terceiros incluídos.

O proprietário autorizou a licença MIT para o código próprio do RoadLab e exemplos/assets sintéticos autorizados. Materiais de terceiros estão fora dessa concessão e preservam seus próprios avisos. Consulte o [status da licença](LICENSE_STATUS.html), a [licença MIT](LICENSE) e os [avisos de terceiros](THIRD_PARTY_NOTICES.html).

For English, see [README.md](README.md).

## Histórico do projeto

- **Publicação:** repositório criado em 2026-12-07.
- **Linha de origem:** Nova implementação pública iniciada em 06/12/2026 (segundo o autor); o código do RoadLab R3 privado anterior (novembro de 2026) não foi copiado.
- **Último push verificado:** 2026-12-16. Estado: experimental.
- **Desenvolvimento e uso de IA:** A maior parte do código foi gerada com assistentes de IA (incluindo Codex, ChatGPT e Claude) sob a direção do autor; algumas partes foram escritas pelo autor. Não se reivindica autoria linha a linha. Contribuição do autor: requisitos, direção técnica, conhecimento do domínio, testes, avaliação de qualidade, integração e decisões.
- **Limites:** Experimental; limitações e resultados negativos estão documentados.
