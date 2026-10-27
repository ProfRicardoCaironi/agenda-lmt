export const aparelhos = [
  { id: 1, name: 'Dell - A', type: 'Notebook', brand: 'Dell', total: 35, available: 35, tone: 'Azul - tag: preta', icon: '▣', location: 'LMT' },
  { id: 2, name: 'Dell - B', type: 'Notebook', brand: 'Dell', total: 36, available: 36, tone: 'Azul - tag: branca', icon: '▣', location: 'LMT' },
  { id: 3, name: 'Positivo', type: 'Notebook', brand: 'Positivo', total: 16, available: 16, tone: 'Preto', icon: '▣', location: 'LMT' },
  { id: 4, name: 'Xaiomi Redmi - 11', type: 'Celular', brand: 'Xaiomi', total: 18, available: 18, tone: 'cinza', icon: '▯', location: 'LMT' },
  { id: 5, name: 'Xaiomi Redmi - 12', type: 'Celular', brand: 'Xaiomi', total: 14, available: 14, tone: 'Preto', icon: '▯', location: 'LMT' },

]

export const emprestimosAtuais = []

export const historicoEmprestimos = []

const salasLegadas = [
  'lab-01',
  'lab-02',
  'lab-03',
  'lab-04',
  'sala-08',
  'sala-12',
  'biblioteca',
  'auditorio',
]

const blocosSalas = [
  ...Array(3).fill('A'),
  ...Array(3).fill('B'),
  ...Array(2).fill('C'),
  ...Array(10).fill('D'),
]

const idsSalas = [
  ...salasLegadas,
  'sala-a-11',
  'sala-a-12',
  ...Array.from({ length: 8 }, (_value, index) => `sala-b-${String(index + 1).padStart(2, '0')}`),
]

export const salas = Array.from({ length: 18 }, (_value, index) => {
  const block = blocosSalas[index]
  const blockName = { A: 'Kids A', B: 'Kids B', C: 'C', D: 'D' }[block]
  const number = blocosSalas.slice(0, index).filter((roomBlock) => roomBlock === block).length + 1
  const id = idsSalas[index]
  return {
    id,
    name: `Sala ${String(number).padStart(2, '0')} - Bloco ${blockName}`,
    kind: 'Sala de aula',
    block,
    devices: ['Livre'],
  }
})

export const itensNavegacao = [
  ['home', 'Home', '⌂'], ['devices', 'Aparelhos', '▣'], ['loans', 'Empréstimos', '↔'],
  ['map', 'Mapa da escola', '⌆'], ['history', 'Histórico', '◷'], ['profile', 'Meu perfil', '♙'],
]

export const funcoesComAcessoAdmin = [
  'Diretoria',
  'Secretaria',
  'Orientador de Educação Digital',
]

export const dadosPaginas = {
  home: ['Visão geral', 'Tenha uma visão completa dos seus aparelhos e empréstimos.'],
  devices: ['Aparelhos', 'Consulte a disponibilidade do acervo escolar.'],
  loans: ['Empréstimos', 'Consulte os empréstimos de todos os usuários.'],
  map: ['Mapa da escola', 'Encontre salas e aparelhos em utilização.'],
  history: ['Histórico', 'Consulte suas movimentações anteriores.'],
  profile: ['Meu perfil', 'Seus dados e empréstimos em um só lugar.'],
  admin: ['Home', 'Painel integrado do acervo, empréstimos e gestão da escola.'],
}
