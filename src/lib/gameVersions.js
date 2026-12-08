// Versões do jogo Unity. Cada versão vive em public/games/<id>/Build/...
// e é listada em public/games/versions.json. Funções puras (testáveis em Node).

export const MANIFEST_URL = '/games/versions.json'
const ID_RE = /^[A-Za-z0-9._-]{1,30}$/

// Escolhe a versão: a pedida (se existir) -> "latest" -> a última da lista
export function resolveVersion(manifest, requested) {
  const list = Array.isArray(manifest?.versions)
    ? manifest.versions.filter((v) => v && ID_RE.test(String(v.id)))
    : []
  if (!list.length) throw new Error('Nenhuma versão do jogo disponível')
  const byId = (id) => list.find((v) => v.id === id)
  return (requested && byId(requested)) || byId(manifest.latest) || list[list.length - 1]
}

// URLs do build Unity para uma versão
export function buildConfig(version) {
  if (!ID_RE.test(String(version?.id))) throw new Error('Versão inválida')
  const name = version.buildName || 'LogioxWeb'
  const base = `/games/${version.id}`
  const dir = `${base}/Build`
  return {
    loaderUrl: `${dir}/${name}.loader.js`,
    config: {
      arguments: [],
      dataUrl: `${dir}/${name}.data`,
      frameworkUrl: `${dir}/${name}.framework.js`,
      codeUrl: `${dir}/${name}.wasm`,
      streamingAssetsUrl: `${base}/StreamingAssets`,
      companyName: 'DefaultCompany',
      productName: 'Logiox_Final',
      productVersion: version.id,
    },
  }
}
