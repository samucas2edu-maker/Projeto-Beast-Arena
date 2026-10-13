'use strict';
// =============================================================
// Ícones dos itens (v0.30, só na tela). Todo item do jogo tem um ícone em
// pixel art de 16x16, montado com os modelos desenhados aqui (TPL) e pintado
// com as cores do item: a cor principal (a), a segunda (d) e a de destaque
// (g), cada uma com o seu tom claro e o escuro (b/c, e/f, h/i), mais as cores
// fixas (FIXED: metal, papel, madeira, vidro, ouro...). Cada camada ganha o
// contorno escuro sozinha.
//  - recurso: pela categoria e pelo nível (o metal, a madeira, a gema, o peixe
//    de cada nível têm a sua cor); ferramenta: pelo metal do nível;
//  - receita: o que ela faz + o pergaminho no canto;
//  - comida: pelo prato; joia: pelo metal e pela gema; poção: pelo frasco;
//  - selas e skins ganham também uma prévia (a montaria e o treinador vestido).
// spec(ref) diz o ícone de qualquer coisa: id de item (ITEMS, ou o item da
// história vindo do servidor), 'p:<poção>', 'cs:<oferta da Loja de Cristais>',
// 'cos:<cosmético>', 'job:<profissão>' e as moedas ('gold', 'crystals',
// 'dna', 'energy', 'xp', 'title'). O teste confere que todos têm ícone.
// =============================================================

const ItemIcons = (() => {
  // ---------------- modelos (16x16 no máximo; centralizados, ou em "at") ----------------
  const TPL = {
    // poções e remédios (vidro l/t, líquido a, rolha r/s)
    vial: [
      '...ss...',
      '...rr...',
      '..lttl..',
      '..ltal..',
      '.ltaaal.',
      '.lbaaal.',
      'lbbaaacl',
      'lbaaaacl',
      'laaaaacl',
      '.laaccl.',
      '..llll..',
    ],
    flask: [
      '.....ss.....',
      '.....rr.....',
      '.....tl.....',
      '.....tl.....',
      '....ltal....',
      '...ltaaal...',
      '..ltbaaaal..',
      '.ltbbaaaaal.',
      '.lbbaaaaaal.',
      '.laaaaaaacl.',
      '.laaaaaaacl.',
      '..laaaaccl..',
      '...lccccl...',
      '....llll....',
    ],
    bottle: [
      '...ssss...',
      '...rrrr...',
      '....ll....',
      '...ltal...',
      '..ltaaal..',
      '.ltbaaaal.',
      '.lbaaaaal.',
      '.lbqqqqql.',
      '.lbpgpppl.',
      '.lapggppl.',
      '.laqqqqql.',
      '.laaaaacl.',
      '.lcccccll.',
      '..llllll..',
    ],
    crownFlask: [
      '..y..yy..y..',
      '..yy.yy.yy..',
      '..yyyyyyyy..',
      '..zyvyyvyz..',
      '..zzzzzzzz..',
      '.....tl.....',
      '....ltal....',
      '...ltaaal...',
      '..ltbaaaal..',
      '.ltbbaaaaal.',
      '.laaaaaaacl.',
      '.laaaaaaacl.',
      '..lccccccl..',
      '...llllll...',
    ],
    seed: [
      '.....ee..',
      '...eedde.',
      '..edd....',
      '....d....',
      '...bba...',
      '..bbaaa..',
      '.bbaaaaa.',
      '.baaaaac.',
      '.aaaaaac.',
      '.aaaaacc.',
      '..aaccc..',
      '...ccc...',
    ],
    // materiais dos monstros
    scale: [
      '...bbbb...',
      '.bbbaaabb.',
      '.bbaaaaaa.',
      'bbaaeeeaac',
      'baaeaaaeac',
      'baeaaaaaec',
      'baaaaaaaac',
      '.aaaaaaac.',
      '.aaaaaacc.',
      '..aaaacc..',
      '...accc...',
      '....cc....',
    ],
    feather: [
      '..........b.',
      '........bbbb',
      '.......bbdaa',
      '......bbdaac',
      '.....bbdaac.',
      '....bbdaac..',
      '...bbdaac...',
      '..bbdaac....',
      '..bdaac.....',
      '..daac......',
      '.d..........',
      'd...........',
    ],
    tuft: [
      '..b...b....',
      '.bab.bab.b.',
      '.bab.baabab',
      'baaabaaabac',
      'baaaaaaaaac',
      'baaaaaaaacc',
      '.aaaaaaaac.',
      '..aaaaacc..',
      '....ccc....',
    ],
    claw: [
      '....bbb...',
      '..bbaaab..',
      '.baaaaaac.',
      'baaacccaac',
      'baac...cac',
      'bac.....cc',
      'bac.......',
      'aac.......',
      '.ac.......',
      '.cc.......',
    ],
    goo: [
      '....bbbb....',
      '...baaaab...',
      '..baawaaab..',
      '..bawaaaaa..',
      '.baaaaaaaac.',
      '.baaaaaaaac.',
      'baaaaaaaaacc',
      'aaaaaaaaaacc',
      '.a.aa.aac.c.',
      '.a..c..c....',
    ],
    halo: [
      '...bbbbbb...',
      '.bbaaaaaabb.',
      'baa......aac',
      'ba........ac',
      'baa......aac',
      '.bcaaaaaacc.',
      '...cc..ccc..',
    ],
    eye: [
      '....bbbb....',
      '..bbwwwwbb..',
      '.bwwwddwwwb.',
      'bwwwdkkdwwwc',
      'bwwwdkkdwwwc',
      '.cwwwddwwwc.',
      '..ccwwwwcc..',
      '....cccc....',
    ],
    orb: [
      '...bbbb...',
      '.bbwbaaab.',
      '.bwbaaaaa.',
      'bbbaaaaaac',
      'baaaaaaaac',
      'baaaaaaaac',
      'baaaaaaacc',
      '.aaaaaaac.',
      '.caaaaacc.',
      '...cccc...',
    ],
    cloth: [
      'bbbbbbbbb...',
      'baaaaaaaab..',
      'baddaddaab..',
      'baaaaaaaaab.',
      '.baddaddaab.',
      '.baaaaaaaaab',
      '..baddaddaac',
      '..baaaaaaacc',
      '...aacaacac.',
      '....c..c....',
    ],
    horn: [
      '..........b.',
      '.........ba.',
      '........bac.',
      '.......baac.',
      '......bdac..',
      '.....baacc..',
      '....bdacc...',
      '..bbaacc....',
      '.bdaaacc....',
      'baaaacc.....',
      'baaacc......',
      '.ccc........',
    ],
    medal: [
      '.dde.edd.',
      '.dde.edd.',
      '..dd.dd..',
      '...ddd...',
      '..bbbbb..',
      '.bbaaaab.',
      'bbaagaaac',
      'baagggaac',
      'baaagaaac',
      '.baaaaac.',
      '..ccccc..',
    ],
    // Mineiro
    ore: [
      '....eeee....',
      '..eeddddde..',
      '.eddabddddd.',
      '.edaabddadd.',
      'edddddddaadf',
      'eddbaddddddf',
      'eddaadddbadf',
      '.dddddddaaff',
      '.fddddddddf.',
      '..ffffffff..',
    ],
    nugget: [
      '...bbb....',
      '.bbbaab...',
      '.bwbaaabb.',
      'bbaaaaaaab',
      'baaaaaaaac',
      '.aaaaaaacc',
      '..aaacccc.',
      '...ccc....',
    ],
    gem: [
      '...bbbbbb...',
      '..bwbbbaab..',
      '.bwbbaaaaac.',
      'bbbbaaaaaacc',
      'cccccccccccc',
      '.aaabaaaacc.',
      '..aabaaacc..',
      '...abaacc...',
      '....aacc....',
      '.....cc.....',
    ],
    gem2: [
      '....bbbb....',
      '..bbwbbaab..',
      '.bwbbaaaaac.',
      '.bbaabbaacc.',
      'bbaabwwbaacc',
      'baaabwwbaaac',
      'baaaabbaaacc',
      'baaaaaaaaacc',
      '.aaaaaaaacc.',
      '.caaaaaaccc.',
      '..cccccccc..',
      '....cccc....',
    ],
    crystal: [
      '.....b......',
      '....bab.....',
      '....baa..b..',
      '.b..baac.ba.',
      'bab.baac.bac',
      'baa.baac.bac',
      'baacbaacbaac',
      'baacbaacbaac',
      '.aacbaacaac.',
      '.acbaaacac..',
      'ddddddddddd.',
      '.fffffffff..',
    ],
    // Lenhador
    sticks: [
      'b.........b.',
      'ab.......ba.',
      '.ab.....ba..',
      '..ab...ba...',
      '...ab.ba....',
      '...dddddd...',
      '...dddddd...',
      '...ab..ab...',
      '..ab....ab..',
      '.ab......ab.',
      'ab........ab',
      'c..........c',
    ],
    log: [
      '...bbbbbbbbe..',
      '..baacaaaaeee.',
      '.baaaaacaedfde',
      '.bacaaaaaeffde',
      '.baaaacaaedfde',
      '.bcaaaaaaeddde',
      '..caacaaacee..',
      '...ccccccce...',
    ],
    drop: [
      '...bb...',
      '...ba...',
      '..bwaa..',
      '..baaa..',
      '.bwaaaa.',
      '.baaaaac',
      'baaaaaac',
      'baaaaaac',
      'aaaaaacc',
      '.aaaacc.',
      '..cccc..',
    ],
    rings: [
      '...cccccc...',
      '..caaaaaac..',
      '.caddddddac.',
      'cadeeeeeedac',
      'cadeffffedac',
      'cadefaafedac',
      'cadefaafedac',
      'cadeffffedac',
      'cadeeeeeedac',
      '.caddddddac.',
      '..caaaaaac..',
      '...cccccc...',
    ],
    acorn: [
      '....ss....',
      '...s......',
      '..ddddd...',
      '.deedddd..',
      'dedededdf.',
      'dddddddff.',
      '.abbaaaa..',
      '.bbaaaaac.',
      '.baaaaaac.',
      '..aaaaac..',
      '...aacc...',
      '....c.....',
    ],
    // Fazendeiro
    wheat: [
      '...b..b..b..',
      '..bab.ab.ab.',
      '..aab.ab.ab.',
      '..bab.ab.aa.',
      '..aac.ac.ac.',
      '...ac.dc.c..',
      '....d.d.d...',
      '.....ddd....',
      '......d.....',
      '.....ddd....',
      '....d.d.d...',
      '......d.....',
    ],
    straw: [
      'b.b.b.b.b.',
      'ababababa.',
      '.aaaaaaaa.',
      '.aaaaaaaa.',
      '..aaaaaa..',
      '..dddddd..',
      '..dddddd..',
      '..aaaaaa..',
      '.aaaaaaaa.',
      '.acacacac.',
      'ac.ac.ac.c',
      'c..c..c..c',
    ],
    carrot: [
      '...dd.d...',
      '....ded...',
      '..edddd...',
      '....dd....',
      '...bbaa...',
      '...baaac..',
      '...baaac..',
      '...bcaac..',
      '....aac...',
      '....acc...',
      '....ac....',
      '....ac....',
      '.....c....',
    ],
    veg: [
      '.....dd....',
      '....d.ed...',
      '...bbbdb...',
      '..bbaaaab..',
      '.bbaaaaaac.',
      '.baaaaaaac.',
      'baaaaaaaacc',
      'baaaaaaaacc',
      '.aaaaaaacc.',
      '..aaaaccc..',
      '...cccc....',
    ],
    herb: [
      '.....b.....',
      '....bab....',
      '....bac....',
      '.bb..d..bb.',
      'baab.d.baac',
      'baac.d.bac.',
      '.ac.dd..c..',
      '..bbd.bb...',
      '.baadbaac..',
      '.bacdbac...',
      '..c.d.c....',
      '....d......',
      '....d......',
    ],
    spool: [
      'rrrrrrrrrr',
      'ssssssssss',
      '.bbbbbbbb.',
      '.baaaaaac.',
      '.bacacaac.',
      '.baaaaaac.',
      '.bacacaac.',
      '.baaaaaac.',
      '.aaaaaacc.',
      'rrrrrrrrrr',
      'ssssssssss',
    ],
    flower: [
      '....bbb.....',
      '...baaab....',
      '.bb.aaa.bb..',
      'baab.a.baac.',
      'baaaghgaaac.',
      '.aaagggaac..',
      '..baaaaab...',
      '.baac.caac..',
      '.aac.d..ac..',
      '..c..d......',
      '....dd.ee...',
      '....d.ed....',
      '....d.......',
    ],
    clover: [
      '..bb...bb..',
      '.baab.baac.',
      '.baaabaaac.',
      '..baaaaac..',
      '.bbaaaaabb.',
      'baaaaaaaaac',
      'baacaaacaac',
      '.cc.aaa.cc.',
      '......d....',
      '.......d...',
      '.......d...',
      '........d..',
    ],
    // Caçador
    hide: [
      '.bb......bb.',
      'baab....baac',
      '.baabbbbaac.',
      '..baaaaaac..',
      '.baaaaaaaac.',
      'baaaaaaaaaac',
      'baaaaaaaaaac',
      '.baaaaaaaac.',
      '..baaaaaac..',
      '.baac..baac.',
      'baac....baac',
      '.cc......cc.',
    ],
    yarn: [
      '...bbbbb...',
      '.bbaabaabb.',
      '.baabaabaa.',
      'baabaabaaac',
      'babaabaabac',
      'baabaabaaac',
      'abaabaabacc',
      '.aabaabacc.',
      '.caabaaccd.',
      '...ccccc.dd',
      '.........d.',
    ],
    meat: [
      '..bbbb......',
      '.baaaab.....',
      'baabaaac....',
      'baaaaaac....',
      'baaaaaacc...',
      '.aaaaaccw...',
      '..accc.ww...',
      '........ww..',
      '.........ww.',
      '........wwmw',
      '.........mm.',
    ],
    bone: [
      '.bb......bb.',
      'baab....baac',
      'baabbbbbaaac',
      '.aaaaaaaaac.',
      'baacccccaac.',
      'baac....caac',
      '.cc......cc.',
    ],
    pelt: [
      '.bb......bb.',
      'bdab....bdac',
      '.badbbbbdac.',
      '..baddaaac..',
      '.baaaaddaac.',
      'badddaaaadac',
      'baaaaddaaaac',
      '.baddaaadac.',
      '..baaaddac..',
      '.bdac..bdac.',
      'baac....baac',
      '.cc......cc.',
    ],
    fang: [
      'bbbbbb..',
      'baaaaac.',
      '.baaaac.',
      '.baaaac.',
      '..baac..',
      '..baac..',
      '..baac..',
      '...bc...',
      '...bc...',
      '...c....',
    ],
    // Pescador
    fish: [
      '....bbbbb.....',
      '..bbaaaaab..b.',
      '.bakaaaaaab.bb',
      'baaaaaaaaaabba',
      'baaaaeeeaaaaac',
      '.aaeeeeeaac.cc',
      '..cccaaacc..c.',
      '.....cc.......',
    ],
    fish2: [
      '.....gg.......',
      '....gggg....g.',
      '..bbaaaab..gg.',
      '.bakadaadb.gg.',
      'baaaadaadabgg.',
      'baaaadaadaaagg',
      '.aaaadaadac.gg',
      '..ccaaaacc..g.',
      '....g..g......',
    ],
    kelp: [
      '...b....b.',
      '..ba...ba.',
      '..ab..bac.',
      '.ba...ac..',
      '.ab..ba...',
      '..ab.ab...',
      '..ba..ab..',
      '.bac..ba..',
      '.ab..bac..',
      '..ab.ab...',
      '..ba.ba...',
      '..aa.aa...',
      '.cccccc...',
    ],
    shell: [
      '....bbbb....',
      '..bbabbabb..',
      '.babbabbabc.',
      'babbabbabbac',
      'babbtwwbbbac',
      '.abtwwwwmac.',
      '.abwwwwwmac.',
      '..cbmmmmcc..',
      '...cdddc....',
      '....ccc.....',
    ],
    // ferramentas (cabeça de metal a/b/c, cabo r/s)
    pickaxe: [
      '...bbbb.......',
      '.bbaaaabb.....',
      'baac..rcaab...',
      'bc....rs.cab..',
      'b....rs....ab.',
      '....rs......c.',
      '...rs.........',
      '..rs..........',
      '.rs...........',
      'rs............',
    ],
    axe: [
      '.rs.......',
      '.rs....bb.',
      '.rs...bwab',
      '.rsbbbbaab',
      '.rsaaaaaab',
      '.rsaaaaaab',
      '.rscccaaab',
      '.rs...caab',
      '.rs....cc.',
      '.rs.......',
      '.rs.......',
      '.rs.......',
      '.ss.......',
    ],
    hoe: [
      '..bbbbbbb...',
      '.baaaaaaac..',
      '.bccccrsc...',
      '.bc..rs.....',
      '.c..rs......',
      '...rs.......',
      '..rs........',
      '.rs.........',
      'rs..........',
    ],
    boomerang: [
      'bb.........bb.',
      'baa.......baac',
      '.baa.....baac.',
      '..bdd...ddac..',
      '...baabbaac...',
      '....baaaac....',
      '.....cccc.....',
    ],
    rod: [
      '...........rs',
      '..........rs.',
      '.........rs.w',
      '........rs..w',
      '.......rs...w',
      '......rs....w',
      '.....rs.....w',
      '....aa......w',
      '...aars....mm',
      '...rs.......m',
      '..rs.........',
      '.rs..........',
      'rs...........',
    ],
    hammer: [
      '..bbbbbb....',
      '.baaaaaab...',
      '.baaaaaac...',
      '..cccrscc...',
      '.....rs.....',
      '......rs....',
      '.......rs...',
      '........rs..',
      '.........rs.',
      '..........rs',
    ],
    // receitas: o pergaminho (sozinho, ou no canto do que a receita faz)
    scroll: [
      '.qqqqqqqqq..',
      'qppppppppqu.',
      'qpuuuuuupqu.',
      'qppppppppqu.',
      'qpuuuuupppu.',
      'qppppppppqu.',
      'qpuuuuuupqu.',
      'qppppppggqu.',
      'qpppppgggqu.',
      '.qqqqqqqqqu.',
    ],
    scrollSm: { at: [8, 9], rows: [
      '.uqqqqu.',
      'upppppqu',
      'upuuupqu',
      'upppppqu',
      'upuupgqu',
      '.uqqqqu.',
    ] },
    // comidas (prato m/n; a = a comida)
    plate: { at: [1, 11], rows: [
      '.wwwwwwwwwwww.',
      'wmmmmmmmmmmmmw',
      '.nnnnnnnnnnnn.',
    ] },
    fishSm: { at: [2, 5], rows: [
      '...bbbbb....',
      '.bbaaaaab.bb',
      'bakaaaaaabba',
      'baaaaaaaaaac',
      '.ccaaaaacc.c',
      '...ccccc....',
    ] },
    skewer: [
      '...........s',
      '........bbs.',
      '.......baas.',
      '......bdaac.',
      '.....bbsac..',
      '....baas....',
      '...bdaac....',
      '..bbsac.....',
      '.baas.......',
      '.daac.......',
      '.sac........',
      's...........',
    ],
    bowl: [
      '...w..w.....',
      '..w..w..w...',
      '...w..w.w...',
      '.dddddddddd.',
      'bdeeddddeedc',
      'baaaaaaaaaac',
      'baaaaaaaaaac',
      '.baaaaaaaac.',
      '..baaaaaac..',
      '...cccccc...',
    ],
    pie: [
      '....bbbb....',
      '..bbaaaabb..',
      '.babadabab..',
      'baadaadaaac.',
      'babaabaabac.',
      'aaaaaaaaaacc',
      'cccccccccccc',
      '.mmmmmmmmmm.',
      '..nnnnnnnn..',
    ],
    salad: [
      '..g.e.d.g...',
      '.gdeggdedg..',
      'edgdegdgded.',
      '.aaaaaaaaaa.',
      'baaaaaaaaaac',
      '.baaaaaaaac.',
      '..baaaaaac..',
      '...cccccc...',
    ],
    feast: [
      '.....bbbb.....',
      '...bbaaaabb...',
      '..baabaaaaac..',
      '.baaaaaaaaaac.',
      '.baaaaaaaaaac.',
      'gddaaaaaaaacdg',
      '.wwwwwwwwwwww.',
      'wmmmmmmmmmmmmw',
      '.nnnnnnnnnnnn.',
    ],
    pot: [
      '...w..w..w..',
      '..w..w..w...',
      '............',
      'nddddddddddn',
      'onddeeddddno',
      'o.nnnnnnnn.o',
      '.nooooooooo.',
      'nonnnnnnnnnn',
      'nooooooooooo',
      '.noooooooon.',
      '..no....on..',
    ],
    bread: [
      '...bbbbbb...',
      '.bbaabaabb..',
      'baaabaaabaa.',
      'baabaaabaaac',
      'baaaaaaaaaac',
      '.aaaaaaaaacc',
      '..cccccccc..',
    ],
    // joias (metal a, gema d)
    ring: [
      '....dddd....',
      '...deeedf...',
      '....dddf....',
      '...bbbbbb...',
      '..bba..abb..',
      '.bba....abc.',
      '.ba......ac.',
      '.ba......ac.',
      '.bac....acc.',
      '..bcc..ccc..',
      '...cccccc...',
    ],
    necklace: [
      'b..........b',
      'a..........c',
      '.a........c.',
      '.a........c.',
      '..a......c..',
      '...a....c...',
      '....aaac....',
      '.....dd.....',
      '....deed....',
      '....dddf....',
      '.....df.....',
    ],
    // selas, skins e o barco
    saddle: [
      '..bb.....bb..',
      '.baab...baac.',
      '.baaabbbaaac.',
      '..baaaaaaac..',
      '.bdddddddddc.',
      'baaaaaaaaaaac',
      'baaaaaaaaaaac',
      '.caaaaaaaacc.',
      '..m.......m..',
      '..m.......m..',
      '.mm.......mm.',
    ],
    shirt: [
      '...bbbbbbb...',
      '.bbaab.baabb.',
      'baaaabbbaaaac',
      'baaaaadaaaaac',
      'ccbaaaaaaaacc',
      '..baaadaaac..',
      '..baaaaaaac..',
      '..baaadaaac..',
      '..baaaaaaac..',
      '..ccccccccc..',
    ],
    hull: [
      'bb..........bb',
      'baab......baac',
      '.baaaaaaaaaac.',
      '.bdddddddddcc.',
      '..aaaaaaaaac..',
      '...cccccccc...',
    ],
    // itens de história
    letter: [
      'ppppppppppppq',
      'pqpppppppppqq',
      'ppqpppppppqpq',
      'pppqpppppqppq',
      'ppppqpgpqpppq',
      'pppppgggppppq',
      'ppppppgpppppq',
      'pppppppppppqq',
      'qqqqqqqqqqqqq',
    ],
    collar: [
      '...nnnnnn...',
      '.nnmmmmmmnn.',
      'nm........mn',
      'nm........mn',
      'nm........mn',
      '.nnm....mnn.',
      '...nmggmn...',
      '....gggg....',
      '....gkkg....',
      '....gggg....',
    ],
    shard: [
      '....bb....',
      '...baab...',
      '..baaab...',
      '..baaaab..',
      '.baaaaaac.',
      '.baaaaaac.',
      'baaaaaaac.',
      'baaaaaacc.',
      '.aaacaac..',
      '..c..cc...',
    ],
    page: [
      'pppppppq..',
      'pkpppppqq.',
      'pkkpkpppqq',
      'pkpppkpppq',
      'ppppkkpppq',
      'pppppkpppq',
      'pqqqqqqqpq',
      'pppppppppq',
      'pqqqqqqppq',
      'pppppppppq',
      'qqqqqqqqqq',
    ],
    box: [
      '...gg.gg...',
      '....ggg....',
      'bbbbbgbbbbb',
      'baaaagaaaac',
      'baaaagaaaac',
      'ggggggggggg',
      'baaaagaaaac',
      'baaaagaaaac',
      'caaaagaaacc',
      'cccccgccccc',
    ],
    // os pacotes da Loja (v0.47): a bolsa de couro, os cristais saindo do baú, a gema pequena no canto e o calendário
    // (o Passe de 30 Dias). Cores: a = o cristal, d = o couro
    pouch: [
      '..e......e..',
      '...e....e...',
      '....zyyz....',
      '....dddd....',
      '...edddddf..',
      '..eddddddff.',
      '.eddddddddf.',
      '.eddddddddf.',
      '.eddddddddf.',
      '.ddddddddff.',
      '..ddddddff..',
      '...ffffff...',
    ],
    gemsTop: { at: [3, 0], rows: [
      '..bb...bb.',
      '.bwac.bwac',
      '.cccc.cccc',
      '..ac...ac.',
      '...c....c.',
    ] },
    gemSm: { at: [10, 10], rows: [
      '.bbb.',
      'bwbac',
      'ccccc',
      '.aac.',
      '..c..',
    ] },
    cal: [
      '.n.....n...',
      'vnvvvvvnvvv',
      'vvvvvvvvvvv',
      'ppppppppppp',
      'pkpkpkpkpkp',
      'ppppppppppp',
      'pkpkpkpkpkp',
      'ppppppppppp',
      'pkpkpkpkpkp',
      'ppppppppppp',
      'qqqqqqqqqqq',
    ],
    // moedas e ofertas da loja
    coin: [
      '...zzzzz...',
      '.zzyyyyyzz.',
      '.zyxxyyyyz.',
      'zyxyyzyyyyz',
      'zyxyzzzyyyz',
      'zyyyyzyyyyz',
      'zyyyzyzyyyz',
      '.zyyyyyyyz.',
      '.zzyyyyyzz.',
      '...zzzzz...',
    ],
    dnaBig: [
      'a........d',
      '.a......d.',
      '..awwwwd..',
      '...a..d...',
      '....ad....',
      '....da....',
      '...d..a...',
      '..dwwwwa..',
      '.d......a.',
      'd........a',
      '.d......a.',
      '..dwwwwa..',
      '...d..a...',
    ],
    bolt: [
      '.....yyz.',
      '....yxyz.',
      '...yxyz..',
      '..yxyz...',
      '.yxyyyyyz',
      'zzzzyxyz.',
      '...yxyz..',
      '..yxyz...',
      '.yxz.....',
      'yz.......',
    ],
    star: [
      '.....b.....',
      '....bab....',
      '....bac....',
      'bbbbbaacccc',
      '.baaaaaaac.',
      '..baaaaac..',
      '..baaaaac..',
      '.baac.caac.',
      '.bac...cac.',
      'bc.......cc',
    ],
    heart: [
      '.bb.....bb.',
      'bwab...baac',
      'baaab.baaac',
      'baaaawaaaac',
      'baaawwwaaac',
      '.baaawaaac.',
      '..baaaaac..',
      '...baaac...',
      '....bac....',
      '.....c.....',
    ],
    hourglass: [
      'rrrrrrrrr',
      'sssssssss',
      '.laaaaal.',
      '.laaaaal.',
      '..laaal..',
      '...lal...',
      '...lal...',
      '..l.a.l..',
      '.l..a..l.',
      '.l.aaa.l.',
      'rrrrrrrrr',
      'sssssssss',
    ],
    kit: [
      '....ssss....',
      '...s....s...',
      'bbbbbbbbbbbb',
      'baaaaaaaaaac',
      'baaaawwaaaac',
      'baaawwwwaaac',
      'baaawwwwaaac',
      'baaaawwaaaac',
      'baaaaaaaaaac',
      'cccccccccccc',
    ],
    paint: [
      '...nnnnnn...',
      '..n......n..',
      '.dddddddddd.',
      'mdeeddddddm.',
      'mmdmmmmmmmm.',
      'mmdmmmmmmmn.',
      '.mmmmmmmmmn.',
      '.mmmmmmmmnn.',
      '..mmmmmmnn..',
      '..nnnnnnnn..',
    ],
    tag: [
      'kkkkkkkkkkkkk',
      'k..aa...a...k',
      'k.a..a..a...k',
      'k.aaaa..aaa.k',
      'k.a..a..a..ak',
      'k.a..a..aaa.k',
      'kkkkkkkkkkkkk',
    ],
    auraRing: { noOutline: true, rows: [
      '.....h..h.....',
      '..h.........h.',
      '....adgadg....',
      '..ga......ad..',
      '.d..........g.',
      'a............a',
      '.g..........d.',
      '..da......ga..',
      '....gdagda....',
    ] },
    banner: [
      'bbbbbbbbbb',
      'baaaaaaaac',
      'bawwwwwwac',
      'baaaaaaaac',
      'bawwwwaaac',
      'baaaaaaaac',
      'baaaaaaaac',
      'baaac.baac',
      'baac...bac',
      'bac.....ac',
    ],
    // fontes de pontos do passe (pata = natureza, coroa = chefe, espadas = Coliseu)
    paw: [
      '...bb..bb...',
      '..baab.baab.',
      '..bacc.bacc.',
      'bb.cc...cc.b',
      'bab......bab',
      'bac.bbbb.bac',
      '.c.baaaab.c.',
      '..baaaaaab..',
      '..baaaaaac..',
      '...caaaac...',
      '....cccc....',
    ],
    crown: [
      'b....b....b',
      'bb..bab..bb',
      'bab.bab.bab',
      'baabaaabaab',
      'baaaaaaaaac',
      'bavaagaavac',
      'baaaaaaaaac',
      'ccccccccccc',
    ],
    swords: [
      'mn........nm',
      'nmn......nmn',
      '.nmn....nmn.',
      '..nmn..nmn..',
      '...nmnnmn...',
      '....nmmn....',
      '....nmmn....',
      '...gg..gg...',
      '..ggs..sgg..',
      '...s....s...',
      '..s......s..',
      '.ss......ss.',
    ],
    // sobreposições (sem contorno)
    sparkle: { at: [0, 0], noOutline: true, rows: [
      '..............h.',
      '.............hwh',
      '..h...........h.',
      '.hwh............',
      '..h.............',
    ] },
    boltSm: { at: [10, 0], rows: [
      '..yz',
      '.yz.',
      'yyyz',
      '.yz.',
      'yz..',
    ] },
    // poções especiais (v0.42): a pegada da Poção do Bando e a auréola da Poção Divina, no canto
    pawSm: { at: [10, 0], rows: [
      '.g.g.',
      'g...g',
      '.....',
      '.ggg.',
      '.ggg.',
    ] },
    haloSm: { at: [9, 0], rows: [
      '.gggg.',
      'g....g',
      '.gggg.',
    ] },
    arrowUp: { at: [9, 0], rows: [
      '...g...',
      '..ggg..',
      '.ggggg.',
      'ggggggg',
      '..ggg..',
      '..ggg..',
    ] },
    // ---------------- Festival da Pesca (v0.31): a minhoca, o baú e os peixes do mini game ----------------
    worm: [
      '...........bbb',
      '..........baaab',
      '..bbb.....aakab',
      '.baaab...baaac.',
      'baacaab..aacc..',
      'aac..caaaacc...',
      'cc....cccc.....',
    ],
    chest: [
      '.ssssssssssss.',
      'srrrrrrrrrrrrs',
      'srrrrryyrrrrrs',
      'syyyyyzzyyyyys',
      'srrrrrzzrrrrrs',
      'srrrrrrrrrrrrs',
      'srrrrrrrrrrrrs',
      '.ssssssssssss.',
    ],
    // peixes: cabeça para a esquerda (a = corpo, b/c = claro/escuro, d = barriga ou listras, g = nadadeiras, k = olho)
    fSlim: [
      '...bbbbbbb.....',
      '.bbaaaaaaaab..g',
      'bkwaaaaaaaaabgg',
      'aaaaaaaaaaaaagg',
      '.ddddddddddacgg',
      '..ddddddddcc..g',
      '....g...g......',
    ],
    fStripe: [
      '...bbbbbbb.....',
      '.bbadaadaaab..g',
      'bkwadaadaadabgg',
      'aaaadaadaadaagg',
      '.ddddddddddacgg',
      '..ddddddddcc..g',
      '....g...g......',
    ],
    fRound: [
      '....ggggg......',
      '...gbbbbbbb....',
      '..bbaaaaaaab...',
      '.bkwaaaaaaaab.g',
      'baaaaaaaaaaaabg',
      'aaaaaaaaaaaaagg',
      '.addddddddddagg',
      '..ddddddddddc.g',
      '...cdddddcc....',
      '.....g..g......',
    ],
    fKoi: [
      '....ggggg......',
      '...gbbbbbbb....',
      '..bbddaaaddb...',
      '.bkwdddaaddab.g',
      'baaaddaaaaaaabg',
      'aaaaaaaddaaaagg',
      '.aaaaaddddaaagg',
      '..aaaaaddaaac.g',
      '...caaaaaacc...',
      '.....g..g......',
    ],
    fPuffer: [
      '...g..g..g....',
      '.g.bbbbbbb.g..',
      '..baaaaaaab...',
      'gbkwaaaaaaab.g',
      '.baaaaaaaaaab.',
      'gaaaaaaaaaaaag',
      '.adddddddddag.',
      'g.dddddddddc.g',
      '...cdddddcc...',
      '.g..g..g..g...',
    ],
    fEel: [
      '.bbb............',
      'bkwab...bbb.....',
      'aaaaab.baaab..gg',
      '.cdaaabaaaaabgg.',
      '..cdddaaddaac...',
      '.....cc..cc.....',
    ],
    fSquid: [
      '....bbbb....',
      '...baaaab...',
      '..baaaaaab..',
      '.baaaaaaaab.',
      '.aaaaaaaaaa.',
      '.akwaaaakwa.',
      '..adddddda..',
      '.a.a.aa.a.a.',
      'a..a.aa.a..a',
      'a.a..a.a.a.a',
      '..a..a..a...',
    ],
    fSword: [
      '.......ggg......',
      '....bbbbbbbb...g',
      'mmmbkwaaaaaaabgg',
      '...aaaaaaaaaaagg',
      '....dddddddddc.g',
      '.......g........',
    ],
    fRay: [
      '.......bb.......',
      '......baab......',
      '....bbaaaabb....',
      '..bbaagaagaabb..',
      'bbaaaaaaaaaaaabb',
      'aaaaaakaakaaaaaa',
      '.aaaaaaaaaaaaaa.',
      '...aagaaaagaa...',
      '.....aaaaaa.....',
      '.......cc.......',
      '.......c........',
      '........c.......',
    ],
    fLevi: [
      '..g.g.g.........',
      '..gggggbbbbb....',
      '.bbaaaaaaaaab..g',
      'bkwaaaaaaaaaab.g',
      'aaaaaaaaaaaaaabg',
      'aaddaaddaaddaagg',
      '.dddddddddddaagg',
      '..ddddddddddc.gg',
      '...ccddddcc...g.',
      '.....g...g......',
    ],
  };

  // cores fixas das letras que não vêm do item
  const FIXED = {
    w: '#ffffff', k: '#20242c', m: '#d6dde4', n: '#8a96a3', o: '#4d5966',
    p: '#f4e4bc', q: '#d2b07a', u: '#a8844e', r: '#a8703c', s: '#6e4524',
    t: '#e8f6ff', l: '#8fc8e8', y: '#ffd43b', z: '#b8860b', x: '#fff3a6', v: '#e05050', j: '#3a2a1a',
  };
  const OUTLINE = '#141a22';

  // ---------------- cores por nível ----------------
  // metais (Cobre ... Oricalco), madeiras, gemas e o resto: a ordem de METALS/WOODS/GEMS... em js/data/jobs.js
  const METAL = ['#d07a3a', '#c4ccd4', '#8f97a3', '#e2e8f0', '#ffcc4d', '#eef4fa', '#4a7ae0', '#9fe8ff', '#5fcf8a', '#ff9a5a'];
  const WOOD = ['#c8945a', '#e8dcc0', '#a8a070', '#9a6a3a', '#c06a4a', '#7a5030', '#a0442a', '#3a2a2a', '#5a4a40', '#d0a0ff'];
  const GEM = ['#f0f0ff', '#d08a5a', '#4fbf7a', '#a06ad8', '#ffb84d', '#b8324a', '#3a6ad8', '#2fbf6a', '#e0304a', '#e8fbff'];
  const GEM_RARE = ['#e8d8ff', '#ff6aa8', '#7fe0e8', '#c8b040', '#ff9a3a', '#6a8ad8', '#d8e8ff', '#6a5ad8', '#4a4458', '#fff6c0'];
  const LEGEND = ['#ffb13b', '#ffd27a', '#d08aff', '#ff6a6a', '#fff06a', '#8a6aff', '#7affe0', '#9fdcff', '#6ab0ff', '#fff7d0'];
  const GRAIN = ['#e8d070', '#f0c040', '#f0ead0', '#d8b860', '#e0d0a0', '#b89850', '#c87850', '#f0d8b0', '#ffd84a', '#d8f0ff'];
  const VEG = [['carrot', '#f08a3a'], ['veg', '#c8a060'], ['veg', '#8fd05a'], ['veg', '#f0a030'], ['veg', '#e04030'],
    ['veg', '#7a3a9a'], ['veg', '#6aa050'], ['carrot', '#7ac050'], ['veg', '#c8a040'], ['carrot', '#ffb0f0']];
  const HERB = ['#5fd08a', '#e8f0a0', '#9ab88a', '#5a9a5a', '#b48ae8', '#6ab04a', '#c8d8e0', '#8a6a4a', '#d0a060', '#a0c8ff'];
  const FIBER = ['#f8f4ea', '#e0d8b8', '#c8a870', '#a8b070', '#e8e0c0', '#d0d8c8', '#f0f0ff', '#f8e8ff', '#ffd860', '#c8ecff'];
  const FLOWER = ['#e8e8f0', '#e03040', '#ffc830', '#4a8aff', '#c8f0ff', '#ff9ad8', '#40304a', '#e8e0ff', '#ff6a2a', '#ffb0d0'];
  const LEATHER = ['#a8683a', '#b07848', '#8a5a34', '#7a4a2a', '#6a3a24', '#5a4a3a', '#4a3a3a', '#6a6a8a', '#c8b8e8', '#8a2a2a'];
  const WOOL = ['#f2ead8', '#f8f0f0', '#e8e0c8', '#d0c8b8', '#c8b8a0', '#a89070', '#8a8a8a', '#c8e0e8', '#e8f0ff', '#ffe0c0'];
  const MEAT = ['#e05a5a', '#e86a6a', '#d04a4a', '#c04040', '#b83838', '#a03030', '#902a3a', '#8a5aa0', '#e88aa0', '#ff5a3a'];
  const PELT = ['#c8a070', '#d8b080', '#b08850', '#a07040', '#c09060', '#808070', '#605040', '#7a8aa0', '#e0e8f0', '#e8a040'];
  const FISH = ['#a8c8e0', '#9aa8b0', '#7a8a6a', '#8ab8a0', '#d8a050', '#a0b0c0', '#f08a6a', '#ffcc4d', '#b8c8e0', '#9fe8ff'];
  const FISH_RARE = ['#ff8a5a', '#ffd84a', '#d8c880', '#c05040', '#4ab8ff', '#ff6a3a', '#c8f0f0', '#6a8aff', '#ff4a6a', '#5ad0c0'];
  const ALGAE = ['#5fc48a', '#8a7a4a', '#5a7a4a', '#c84a4a', '#4a8a5a', '#7affc0', '#c8e8e0', '#ffd84a', '#3a4a8a', '#9fdcff'];
  const PEARL = ['#e8e0d0', '#e0c8a8', '#f0f0f0', '#ffffff', '#ffd8e0', '#4a4458', '#d0f0f0', '#ffe08a', '#6a7ab0', '#e0f4ff'];
  const SHELL = '#f0c8a8';
  // a cor principal das roupas (AVATAR_OPTIONS.color: [matiz, saturação, luz])
  const outfitColor = (i) => {
    const c = typeof AVATAR_OPTIONS !== 'undefined' && AVATAR_OPTIONS.color[i] ? AVATAR_OPTIONS.color[i] : [210, 0.4, 0.5];
    const rgb = hslToRgb(c[0], c[1], c[2]);
    return rgbToHex(rgb[0], rgb[1], rgb[2]);
  };
  const STAT_SOUP = { str: '#d0603a', def: '#9a8a5a', hp: '#e05a6a', elem: '#8a5ad8', spd: '#5ad07a' };
  const ESSENCE = { essWater: '#4aa8ff', essElectric: '#ffd43b', essFire: '#ff6b35', essEarth: '#b5835a' };

  // ---------------- que ícone cada coisa tem ----------------
  const S = (t, a, d, g, rar) => ({ t: Array.isArray(t) ? t : [t], a: a || '#8aa3b5', d: d || a || '#8aa3b5', g: g || '#ffd43b', rar: rar || null });
  const POTION_ICON = {
    apprentice: ['vial', 'star'], docile: 'vial', serene: 'flask', harmony: 'bottle', radiant: ['flask', 'sparkle'], primordial: ['bottle', 'sparkle'],
    ethereal: ['vial', 'sparkle'], astral: ['flask', 'star'], pack: ['flask', 'pawSm'], divine: ['bottle', 'haloSm'],   // v0.42
    sovereign: 'crownFlask', celestial: ['crownFlask', 'sparkle'],
    // as garantidas (Loja de Cristais): a estrela marca o 100%
    harmonySure: ['bottle', 'star'], sovereignSure: ['crownFlask', 'star'], celestialSure: ['crownFlask', 'star'],
  };
  const POTION_RAR = { radiant: 'epico', primordial: 'epico', sovereign: 'epico', celestial: 'lendario', harmonySure: 'lendario', sovereignSure: 'lendario', celestialSure: 'lendario' };
  function potionSpec(id) {
    const p = POTIONS[id];
    return S(POTION_ICON[id] || 'flask', p ? p.color : '#a78bfa', null, '#ff6b35', POTION_RAR[id]);
  }
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  // comidas do Cozinheiro: pelo prato
  function foodSpec(id, d) {
    const st = d.use && d.use.food ? Object.keys(d.use.food)[0] : null;
    const soup = st ? STAT_SOUP[st] : '#e0a040';
    const name = d.name || '';
    let t;
    if (/^f_cura_/.test(id) || /^Peixe/.test(name)) return S(['plate', 'fishSm'], d.lv >= 10 ? '#ffd27a' : /Arcano/.test(name) ? '#b48ae8' : '#e89850', null, null, null);
    if (/^Pão/.test(name)) return S('bread', '#d8a060', null, null, null);
    if (/^f_equipe_/.test(id)) t = 'pot';
    else if (/Espetinho/.test(name)) t = 'skewer';
    else if (/Torta/.test(name)) t = 'pie';
    else if (/Salada/.test(name)) t = 'salad';
    else if (/Festim|Banquete|Assado|Leitão|Churrasco|Ceia/.test(name)) t = 'feast';
    else t = 'bowl';
    if (t === 'bowl') return S('bowl', '#a86a3a', d.use && (d.use.revive || d.use.reviveTeam) ? '#ffd43b' : soup);
    if (t === 'pot') return S('pot', '#4d5966', '#ffb36b');
    if (t === 'feast') return S(d.masterpiece ? ['feast', 'sparkle'] : 'feast', d.masterpiece ? '#e8a040' : '#b8683a', '#7ac050', '#ffb36b', d.masterpiece ? 'lendario' : null);
    if (t === 'skewer') return S('skewer', '#c0603a', '#7ac050');
    if (t === 'pie') return S('pie', '#e0a050', soup);
    return S('salad', '#c08a50', '#7ac050', '#e04030');
  }
  // itens das profissões
  function jobSpec(id, d) {
    const lv = clamp((d.lv || 1) - 1, 0, 9);
    if (d.kind === 'resource') {
      const leg = d.rarity === 'lendario';
      const L = (t) => (leg ? [t, 'sparkle'] : t);
      switch (d.cat) {
        case 'minerio': return S('ore', METAL[lv], '#8a8f99', null, d.rarity);
        case 'pepita': return S('nugget', METAL[lv], null, null, d.rarity);
        case 'gema': return S('gem', GEM[lv], null, null, d.rarity);
        case 'gemaRara': return S('gem2', GEM_RARE[lv], null, null, d.rarity);
        case 'minLend': return S(L('crystal'), LEGEND[lv], '#8a8f99', null, d.rarity);
        case 'galhos': return S('sticks', WOOD[lv], '#5a3a1a', null, d.rarity);
        case 'tora': return S('log', '#7a5030', WOOD[lv], null, d.rarity);
        case 'resina': return S('drop', lv % 2 ? '#ffb84d' : '#e8a838', null, null, d.rarity);
        case 'cerne': return S('rings', '#6a4024', WOOD[lv], null, d.rarity);
        case 'madLend': return S(L('acorn'), '#ffcc4d', '#a0682a', null, d.rarity);
        case 'grao': return S('wheat', GRAIN[lv], '#a8903a', null, d.rarity);
        case 'palha': return S('straw', GRAIN[lv], '#a86a3a', null, d.rarity);
        case 'vegetal': return S(VEG[lv][0], VEG[lv][1], '#5fbf4a', null, d.rarity);
        case 'erva': return S('herb', HERB[lv], '#4a8a3a', null, d.rarity);
        case 'fibra': return S('spool', FIBER[lv], null, null, d.rarity);
        case 'flor': return S('flower', FLOWER[lv], '#4a9a3a', '#ffd43b', d.rarity);
        case 'fazLend': return S(L('clover'), '#7aef6a', '#4a9a3a', null, d.rarity);
        case 'couro': return S('hide', LEATHER[lv], null, null, d.rarity);
        case 'la': return S('yarn', WOOL[lv], '#a8703c', null, d.rarity);
        case 'carne': return S('meat', MEAT[lv], null, null, d.rarity);
        case 'osso': return S('bone', '#e8e0c8', null, null, d.rarity);
        case 'pelagem': return S('pelt', PELT[lv], '#4a3a2a', null, d.rarity);
        case 'cacLend': return S(L('fang'), '#ffd27a', null, null, d.rarity);
        case 'peixe': return S('fish', FISH[lv], '#f0f0e8', null, d.rarity);
        case 'alga': return S('kelp', ALGAE[lv], null, null, d.rarity);
        case 'perola': return S('shell', SHELL, PEARL[lv], null, d.rarity);
        case 'peixeRaro': return S('fish2', FISH_RARE[lv], '#ffffff', '#ffd43b', d.rarity);
        case 'pesLend': return S(L('fish2'), '#ffcc4d', '#fff3a6', '#ff9a3a', d.rarity);
        default: return S('orb', d.color, null, null, d.rarity);
      }
    }
    if (d.kind === 'tool') {
      const T = { miner: 'pickaxe', lumberjack: 'axe', farmer: 'hoe', trapper: 'boomerang', fisher: 'rod' };
      return S(d.rank === 2 ? [T[d.job] || 'hammer', 'sparkle'] : T[d.job] || 'hammer', METAL[lv], d.job === 'trapper' ? '#7a5030' : null, null, d.rank === 2 ? 'epico' : d.rank === 1 ? 'raro' : null);
    }
    if (d.kind === 'jewel') {
      const t = d.slot === 'colar' ? 'necklace' : 'ring';
      if (d.fx && d.fx.sight) return S([t, 'sparkle'], '#e8e0ff', '#c58cff', null, 'lendario');   // Visão do Outro Mundo (v0.46)
      if (d.masterpiece) return S([t, 'sparkle'], '#ffcc4d', d.slot === 'colar' ? '#7fe0e8' : '#2fbf6a', null, 'lendario');
      return S(t, d.slot === 'colar' ? '#ffcc4d' : METAL[lv], GEM[lv]);
    }
    if (d.kind === 'saddle') {
      if (d.mount && d.mount.boat) return S('hull', '#b07a48', '#7a5030');
      // as exclusivas (v0.31): a Grande Fênix do passe e a Dama das Águas do festival
      if (d.exclusive) return S(['saddle', 'sparkle'], d.color, '#ffe08a', null, d.exclusive === 'pass' ? 'lendario' : 'epico');
      return S(d.masterpiece ? ['saddle', 'sparkle'] : 'saddle', LEATHER[lv], '#e2bb84', null, d.masterpiece ? 'lendario' : null);
    }
    if (d.kind === 'skin') {
      const look = d.look || {};
      if (d.exclusive) return S(['shirt', 'sparkle'], outfitColor(look.color || 0), '#b9a66c', null, d.exclusive === 'apoiador' ? 'lendario' : 'epico');
      return S(d.masterpiece ? ['shirt', 'sparkle'] : 'shirt', outfitColor(look.color || 0), '#ffd43b', null, d.masterpiece ? 'lendario' : null);
    }
    if (d.kind === 'consumable' && d.use) {
      if (d.use.energy) return S(['flask', 'boltSm'], '#ffe066', null, null, d.lv >= 7 ? 'raro' : null);
      if (d.use.boost) return S(['bottle', 'arrowUp'], BOOST_COLOR[d.use.boost.kind] || '#c08bff', null, '#6dff8b', d.use.boost.mult >= 1.4 ? 'raro' : null);
      if (d.use.treat) return S('bone', '#d8a060', null, null, d.lv >= 7 ? 'raro' : null);
      if (d.use.dye != null) return S('paint', d.color);
    }
    if (d.kind === 'consumable') return foodSpec(id, d);
    if (d.kind === 'quest') return S('hull', '#c08a52', '#7a5030');
    return null;
  }
  const BOOST_COLOR = { xp: '#c08bff', gold: '#ffcc4d', dna: '#7ee07e' };
  // itens da história (conteudo/itens.json, vindos do servidor com nome, cor e descrição)
  function questSpec(id, d) {
    const col = (d && d.color) || '#c8b890';
    if (/carta/.test(id)) return S('letter', col, null, '#c83030');
    if (/coleira/.test(id)) return S('collar', col, null, '#ff8a3a');
    if (/fragmento/.test(id)) return S(['shard', 'sparkle'], col);
    if (/pagina|partitura/.test(id)) return S('page', col);
    if (/casco|barco/.test(id)) return S('hull', '#c08a52', '#7a5030');
    return S('box', '#c08a52', null, '#e04040');
  }
  const BASE = {
    tonic: S('vial', '#7ee07e'), elixir: S('bottle', '#5fd4c4', null, '#ff6b9d'), revive: S('seed', '#ffcc4d', '#6abf4b'),
    scale: S('scale', '#6fb8d8', '#bfe8ff'), feather: S('feather', '#e8e0c8', '#a89070'), fur: S('tuft', '#b08850'),
    claw: S('claw', '#d8d0c0'), ectoplasm: S('goo', '#a0f0e0'), halo: S('halo', '#fff0a0', null, null, 'raro'),
    oddEye: S('eye', '#c080e0', '#7a40a0'), core: S('orb', '#ff9a5a'), cloth: S('cloth', '#8090c0', '#c0c8e8'),
    horn: S('horn', '#f0d8b0', '#a08060', null, 'incomum'), bossToken: S('medal', '#ff8a5a', '#c03030', '#ffd43b', 'epico'),
  };
  for (const [id, col] of Object.entries(ESSENCE)) BASE[id] = S(['orb', 'sparkle'], col, null, null, 'raro');
  const CRYSTAL_ICON = {
    boostXp: S(['star', 'arrowUp'], '#c08bff', null, '#6dff8b'), boostGold: S(['coin', 'arrowUp'], '#ffcc4d', null, '#6dff8b'),
    boostDna: S(['dnaBig', 'arrowUp'], '#7ee07e', '#5fd4c4', '#6dff8b'), heal: S('heart', '#ff5a6e'),
    bossReset: S('hourglass', '#ffcf6b'), energy: S('bolt', '#ffd43b'), rescueKit: S('kit', '#e05050'), dye: S('paint', '#ff6b9d'),
  };
  // os pacotes da Loja (v0.47, 'pack:<id>' de conteudo/loja.json): cada um com a sua arte, crescendo com o pacote
  const PACK_ICON = {
    cristais_60: () => S('gem', '#5fd4ff', null, null, 'raro'),
    cristais_330: () => S(['pouch', 'gemSm'], '#5fd4ff', '#b07840', null, 'raro'),
    cristais_700: () => S(['chest', 'gemsTop'], '#5fd4ff', null, null, 'epico'),
    cristais_1500: () => S(['chest', 'gemsTop', 'sparkle'], '#5fd4ff', null, null, 'lendario'),
    pacote_inicial: () => S(['box', 'sparkle'], '#5fd4c4', null, '#ffd43b', 'raro'),
    passe_temporada: () => S(['star', 'sparkle'], '#5fd4c4', null, null, 'epico'),
    passe_pesca: () => S(['worm', 'sparkle'], '#ffcc4d', null, null, 'epico'),
    assinatura_mensal: () => S(['crown', 'sparkle'], '#ff9f43', null, null, 'epico'),
    pacote_apoiador: () => spec('sk_apoiador'),
    passe_30_dias: () => S(['cal', 'gemSm'], '#5fd4ff', null, null, 'raro'),
  };
  const MONEY = {
    gold: S('coin', '#ffcc4d'), crystals: S('gem', '#5fd4ff', null, null, 'raro'), dna: S('dnaBig', '#7ee07e', '#5fd4c4'),
    energy: S('bolt', '#ffd43b'), xp: S('star', '#c08bff'), title: S('banner', '#ff9f43'), pass: S('star', '#5fd4c4'),
    monster: S('paw', '#ffcc4d'),   // (v0.51) monstro de presente da equipe, no correio
    // de onde vêm os pontos do Passe de Temporada
    'src:wild': S('paw', '#b08850'), 'src:trainer': S('medal', '#4aa8ff', '#3a6ad8', '#ffd43b'), 'src:boss': S('crown', '#ffcc4d'),
    'src:pvp': S('swords', '#c8d0d8', null, '#ffcc4d'), 'src:ranked': S(['swords', 'sparkle'], '#ffcc4d', null, '#c08bff'), 'src:quest': S('scroll', '#d2b07a', null, '#e05050'), 'src:daily': S('box', '#c08a52', null, '#e04040'),
  };
  // os peixes do Festival da Pesca: o modelo e as cores de cada espécie (ref 'fish:<espécie>')
  const FISH_ICON = {
    lambari: ['fSlim', '#e8c45a', '#fff0b0', '#c8902a'], tilapia: ['fStripe', '#7a9a6a', '#d8e0c8', '#4a6a3a'],
    carpa: ['fRound', '#b8c4cc', '#f4f6f8', '#7a8693'], truta: ['fStripe', '#7fa8c8', '#ff8a9a', '#3a6a8a'],
    robalo: ['fStripe', '#9aa8b0', '#3a3a4a', '#5a6a7a'], baiacu: ['fPuffer', '#e8d070', '#fff8d0', '#8a6a2a'],
    enguia: ['fEel', '#3a5a8a', '#ffe066', '#1a2a4a'], lula: ['fSquid', '#c86a8a', '#f8c8d8', '#7a2a4a'],
    espada: ['fSword', '#4a7ab8', '#e8f0f8', '#1a3a6a'], koi: ['fKoi', '#f4f2ec', '#ff5a2a', '#e8a838'],
    arraia: ['fRay', '#5a6ad8', '#e8f4ff', '#ffd43b'], leviata: [['fLevi', 'sparkle'], '#ffcc4d', '#fff3a6', '#ff9a3a'],
  };
  const JOB_ICON = {
    miner: () => S('pickaxe', METAL[0]), lumberjack: () => S('axe', METAL[2]), farmer: () => S('hoe', METAL[1]),
    trapper: () => S('boomerang', '#c8945a'), fisher: () => S('rod', METAL[3]),
    cook: () => S('bowl', '#a86a3a', '#e0a040'), alchemist: () => S('flask', '#c08bff'), jeweler: () => S('ring', '#ffcc4d', '#e0304a'),
    tamer: () => S('saddle', '#a8683a', '#e2bb84'), tailor: () => S('shirt', '#ff9ed2', '#ffd43b'), smith: () => S('hammer', '#a6b0b8'),
  };

  // ref: string (id ou prefixo:id) ou o objeto de um item vindo do servidor ({ id, kind, color, ... })
  function spec(ref) {
    let id = typeof ref === 'string' ? ref : ref && ref.id;
    const obj = typeof ref === 'object' ? ref : null;
    if (!id) return S('box', '#8aa3b5');
    if (id.startsWith('p:')) return potionSpec(id.slice(2));
    if (id.startsWith('cs:')) {
      const k = id.slice(3), o = typeof CRYSTAL_SHOP !== 'undefined' ? CRYSTAL_SHOP[k] : null;
      if (CRYSTAL_ICON[k]) return CRYSTAL_ICON[k];
      if (o && o.goods && o.goods.potions) return potionSpec(Object.keys(o.goods.potions)[0]);
      return S('box', '#5fd4ff');
    }
    if (id.startsWith('pack:')) return has(PACK_ICON, id.slice(5)) ? PACK_ICON[id.slice(5)]() : S(['gem', 'sparkle'], '#5fd4ff', null, null, 'raro');
    if (id.startsWith('cos:')) {
      const c = typeof COSMETICS !== 'undefined' ? COSMETICS[id.slice(4)] : null;
      if (!c) return S('tag', '#ffffff');
      return c.kind === 'aura' ? S('auraRing', c.colors[0], c.colors[1], c.colors[2], 'epico') : S('tag', c.color);
    }
    if (id.startsWith('job:')) return JOB_ICON[id.slice(4)] ? JOB_ICON[id.slice(4)]() : S('hammer', '#a6b0b8');
    if (id.startsWith('fish:')) {
      const f = FISH_ICON[id.slice(5)], sp = typeof FISH_SPECIES !== 'undefined' ? FISH_SPECIES[id.slice(5)] : null;
      return f ? S(f[0], f[1], f[2], f[3], sp ? sp.rar : null) : S('fish', '#7fb8e0', '#f0f0e8');
    }
    if (id === 'chest') return S('chest', '#c08a52');
    if (MONEY[id]) return MONEY[id];
    if (has(POTIONS, id) && !(typeof ITEMS !== 'undefined' && has(ITEMS, id))) return potionSpec(id);
    const d = typeof ITEMS !== 'undefined' && has(ITEMS, id) ? ITEMS[id] : obj;
    if (has(BASE, id)) return BASE[id];
    if (d && d.kind === 'recipe' && typeof JOB_RECIPES !== 'undefined' && has(JOB_RECIPES, d.recipe)) {
      const r = JOB_RECIPES[d.recipe];
      const out = r.out.potion ? potionSpec(r.out.potion) : spec(r.out.item);
      const mp = r.out.item && ITEMS[r.out.item] && ITEMS[r.out.item].masterpiece;
      return Object.assign({}, out, { t: out.t.filter((t) => t !== 'sparkle').concat(['scrollSm']), rar: mp ? 'lendario' : r.event ? 'epico' : r.shop || r.quest ? null : 'raro' });
    }
    if (d && (d.job || ['tool', 'jewel', 'saddle', 'skin', 'resource'].includes(d.kind))) { const s = jobSpec(id, d); if (s) return s; }
    if (d && d.kind === 'quest') return questSpec(id, d);
    if (d && d.kind === 'event') return S(['worm', 'sparkle'], d.color || '#ffcc4d', null, null, 'epico');
    if (d && d.kind === 'consumable') return S('vial', d.color);
    if (d && d.kind === 'material') return S('orb', d.color);
    if (d && d.kind === 'token') return S('medal', d.color, '#c03030', '#ffd43b');
    return S('box', (d && d.color) || '#8aa3b5');
  }

  // ---------------- desenho ----------------
  const shade = (hex, t) => {
    const c = hexToRgb(hex), to = t > 0 ? [255, 255, 255] : [0, 0, 0];
    const m = mixRgb(c, to, Math.abs(t));
    return rgbToHex(m[0], m[1], m[2]);
  };
  function palette(sp) {
    const P = Object.assign({}, FIXED);
    for (const [k, base] of [['a', sp.a], ['d', sp.d], ['g', sp.g]]) {
      const i = 'adg'.indexOf(k);
      P[k] = base;
      P['beh'[i]] = shade(base, 0.42);
      P['cfi'[i]] = shade(base, -0.32);
    }
    return P;
  }
  const keyOf = (sp) => sp.t.join('+') + '|' + sp.a + '|' + sp.d + '|' + sp.g;
  const cache = new Map();
  function layerPixels(name) {
    const def = TPL[name];
    if (!def) return null;
    const rows = Array.isArray(def) ? def : def.rows;
    const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
    const at = !Array.isArray(def) && def.at ? def.at : [Math.floor((16 - w) / 2), Math.floor((16 - h) / 2)];
    return { rows, w, h, x: at[0], y: at[1], outline: Array.isArray(def) || !def.noOutline };
  }
  // pixels finais do ícone (16x16 de cores ou null): o teste e a tela usam o mesmo desenho
  function pixels(sp) {
    const P = palette(sp);
    const out = new Array(256).fill(null);
    for (const name of sp.t) {
      const L = layerPixels(name);
      if (!L) continue;
      const lay = new Array(256).fill(null);
      L.rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '.' || ch === ' ') continue;
          const px = L.x + x, py = L.y + y;
          if (px < 0 || py < 0 || px > 15 || py > 15) continue;
          lay[py * 16 + px] = P[ch] || P.a;
        }
      });
      if (L.outline) {
        const edge = [];
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          if (lay[y * 16 + x]) continue;
          if ((x > 0 && lay[y * 16 + x - 1]) || (x < 15 && lay[y * 16 + x + 1]) || (y > 0 && lay[(y - 1) * 16 + x]) || (y < 15 && lay[(y + 1) * 16 + x])) edge.push(y * 16 + x);
        }
        for (const i of edge) lay[i] = OUTLINE;
      }
      for (let i = 0; i < 256; i++) if (lay[i]) out[i] = lay[i];
    }
    return out;
  }
  function canvasOf(sp) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    const px = pixels(sp);
    for (let i = 0; i < 256; i++) if (px[i]) { ctx.fillStyle = px[i]; ctx.fillRect(i % 16, Math.floor(i / 16), 1, 1); }
    return c;
  }
  function url(ref) {
    const sp = ref && ref.t && ref.a ? ref : spec(ref);
    const k = keyOf(sp);
    let u = cache.get(k);
    if (!u) { u = canvasOf(sp).toDataURL(); cache.set(k, u); }
    return u;
  }
  // o ícone num quadradinho com a cor da raridade (size: 16, 32 ou 48: sempre ampliação inteira)
  function icon(ref, size, opts) {
    const sp = spec(ref);
    size = size || 32;
    const img = document.createElement('img');
    img.src = url(sp);
    img.width = size; img.height = size;
    img.alt = '';
    img.className = 'px-img';
    if (opts && opts.bare) return img;
    const box = document.createElement('span');
    box.className = 'item-ic' + (size <= 16 ? ' sm' : size >= 48 ? ' lg' : '') + (sp.rar ? ' rar-' + sp.rar : '');
    box.appendChild(img);
    return box;
  }
  // prévia: a sela mostra a montaria (js/models/mounts.js) e a skin, o treinador vestido (js/avatar.js)
  function preview(ref, look) {
    const id = typeof ref === 'string' ? ref : ref && ref.id;
    const d = typeof ITEMS !== 'undefined' && has(ITEMS, id) ? ITEMS[id] : null;
    if (d && d.kind === 'saddle' && d.mount && typeof Mounts !== 'undefined' && Mounts.def(d.mount.model)) {
      const box = document.createElement('span');
      box.className = 'item-preview mount';
      box.appendChild(Mounts.portrait(d.mount.model));
      return box;
    }
    if (d && d.kind === 'skin' && look && typeof Avatar !== 'undefined' && typeof effectiveLook === 'function') {
      const box = document.createElement('span');
      box.className = 'item-preview skin';
      box.appendChild(Avatar.portrait(effectiveLook(look, id), 2, 's'));
      return box;
    }
    return null;
  }
  const rarityOf = (ref) => spec(ref).rar;
  return { TPL, FIXED, spec, pixels, url, icon, preview, rarityOf, layerPixels, hasPack: (id) => has(PACK_ICON, id) };
})();
