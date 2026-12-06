# Créditos dos modelos 3D

## padrao.vrm

- **Modelo:** VRM1_Constraint_Twist_Sample (v1.0.1), VRM 1.0
- **Autor:** pixiv Inc. — (c) 2022 pixiv Inc.
- **Origem:** repositório `pixiv/three-vrm`, `packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm`
  <https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm>
- **Licença:** VRM Public License 1.0 — <https://vrm.dev/licenses/1.0/> (declarada nos metadados do próprio arquivo, `VRMC_vrm.meta`):
  - uso do avatar: `everyone`
  - uso comercial: `corporation` (permitido, inclusive por empresas)
  - redistribuição: permitida (`allowRedistribution: true`)
  - modificação: `allowModificationRedistribution`
  - crédito: `unnecessary` (mantido aqui mesmo assim)
  - uso violento/sexual: permitido; uso político/religioso: permitido; uso antissocial ou de ódio: **não** permitido
- **Alterações:** nenhuma; só renomeado para `padrao.vrm`.

É o modelo que o estilo `vrm` usa para humanoides cujo `visual.vrm` está vazio.

## Como usar outro modelo

1. Exporte um `.vrm` (VRM 0.x ou 1.0), por exemplo do VRoid Studio, e coloque nesta pasta (`public/modelos/shinkai.vrm`).
2. Aponte o personagem para ele: `visual.vrm = '/modelos/shinkai.vrm'`.
   Para trocar o modelo padrão de todos, substitua `padrao.vrm`.
3. Registre aqui a origem e a licença de cada arquivo novo.
