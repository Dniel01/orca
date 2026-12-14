import { describe, expect, it } from 'vitest'
import { artifactBelongsToBot, nestArtifacts, parseArtifactIndex } from './artifact-index'

describe('parseArtifactIndex', () => {
  it('reads Traycer fields: kind, ticket status and tags', () => {
    expect(
      parseArtifactIndex(
        '---\ntitle: Login\nkind: story\nstatus: 1\ntags: [auth, "web"]\n---\n',
        'x'
      )
    ).toEqual({ title: 'Login', kind: 'ticket', bot: null, status: 'doing', tags: ['auth', 'web'] })
    expect(parseArtifactIndex('---\nkind: spec\nstatus: 2\n---\n', 'x').status).toBeNull()
  })

  it('reads the title and type from the index frontmatter', () => {
    expect(
      parseArtifactIndex('---\ntitle: Sala Enigma\ntype: maqueta\n---\n# Ignorado\n', 'sala')
    ).toEqual({ title: 'Sala Enigma', kind: 'mockup', bot: null, status: null, tags: [] })
  })

  it('uses the first heading when the index has no title', () => {
    expect(parseArtifactIndex('# Plan de sala\n\nTexto\n', 'sala')).toEqual({
      title: 'Plan de sala',
      kind: 'file',
      bot: null,
      status: null,
      tags: []
    })
  })

  it('uses the folder name when the index has neither', () => {
    expect(parseArtifactIndex('sin titulo\n', 'sala')).toEqual({
      title: 'sala',
      kind: 'file',
      bot: null,
      status: null,
      tags: []
    })
  })

  it('keeps an artifact with the bot named in its index, and a home artifact with any bot', () => {
    expect(parseArtifactIndex('---\ntitle: Sala\ntype: plan\nbot: Prime\n---\n', 'sala').bot).toBe(
      'Prime'
    )
    expect(
      artifactBelongsToBot({ bot: 'Prime', fromBotHome: false }, { id: 'bot-1', name: 'Prime' })
    ).toBe(true)
    expect(
      artifactBelongsToBot({ bot: null, fromBotHome: true }, { id: 'bot-1', name: 'Prime' })
    ).toBe(true)
    expect(
      artifactBelongsToBot({ bot: 'Otro', fromBotHome: false }, { id: 'bot-1', name: 'Prime' })
    ).toBe(false)
  })
})

describe('nestArtifacts', () => {
  it('keeps a document that contains other documents as their parent', () => {
    const [root] = nestArtifacts([
      { relativePath: '.artefactos/documento/index.md', title: 'Documento' },
      { relativePath: '.artefactos/documento/ticket/index.md', title: 'Ticket' },
      { relativePath: '.artefactos/documento/maqueta/index.md', title: 'Maqueta' }
    ])
    expect(root?.item.title).toBe('Documento')
    expect(root?.children.map((child) => child.item.title)).toEqual(['Ticket', 'Maqueta'])
  })
})
