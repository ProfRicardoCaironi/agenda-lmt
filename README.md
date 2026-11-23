# Agenda LMT

Aplicação React/Vite com API Express e banco SQLite para o acervo e empréstimos escolares.

## Primeira execução

Requer Node.js 22.14 ou superior.

No Windows, se `npm ci` tentar compilar `better-sqlite3` e falhar com `node-gyp`, instale Python 3 e o Visual Studio Build Tools com a carga de trabalho **Desenvolvimento para desktop com C++**, e execute `npm ci` novamente.

1. Instale as dependências com `npm ci` para usar as versões fixadas no lockfile.
2. Copie `.env.example` para `.env`.
3. Configure `BOOTSTRAP_ADMIN_RF`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_PASSWORD` para provisionar uma conta administrativa institucional. O RF deve ter exatamente 7 dígitos, o e-mail deve terminar em `@senaisp.edu.br` e a senha deve ter pelo menos 12 caracteres (limite de 72 bytes). `BOOTSTRAP_ADMIN_ROLE` é opcional; aceita `Diretoria`, `Secretaria` ou `Orientador de Educação Digital` e usa `Diretoria` quando omitido. O bootstrap é executado quando não existe administrador institucional ativo, mesmo que já haja contas de funcionários. Depois de confirmar o primeiro acesso, remova as variáveis de bootstrap do ambiente. Em desenvolvimento local, também é possível configurar `DEV_ADMIN_RF` e entrar como desenvolvedor; essa conta é exclusiva de desenvolvimento e não substitui uma conta administrativa institucional em produção.
4. Execute `npm run dev` e abra o endereço Vite exibido no terminal.
5. Entre com o registro funcional e a senha configurados. Na Home do gestor, use as abas **Gerenciar acervo**, **Gerenciar salas de aula** e **Gerenciar contas** para administrar o sistema. O cadastro público permite acesso imediato; pedidos públicos de função administrativa ficam pendentes até aprovação.

Na primeira inicialização, o servidor cria o banco `data/sesi.db`, as salas e os aparelhos iniciais. O banco e as credenciais do `.env` são locais e não devem ser enviados ao repositório. Em produção, a API recusa a inicialização se não houver administrador institucional ativo e as variáveis de bootstrap não estiverem configuradas corretamente.

## Acesso local para desenvolvedores

Opcionalmente, em desenvolvimento local, preencha `DEV_ADMIN_RF` com um código de desenvolvedor de exatamente 4 dígitos. O formulário pede somente esse código. A API só habilita essa entrada fora de produção e aceita a autenticação apenas por conexão local (loopback); a conta dev não aparece na lista administrativa de usuários. Não configure essa variável em produção.

## Comandos

- `npm run dev`: inicia a API local na porta 3003 e o Vite na porta 5173 (ou na próxima disponível). A API reinicia ao detectar alterações no servidor; se algum dos processos falhar, o outro também é encerrado. O proxy do Vite usa a porta definida em `PORT`, se configurada.
- `npm run dev:api`: inicia apenas a API.
- `npm run build`: gera os arquivos estáticos do frontend.
- `npm start`: inicia a API e serve os arquivos de `dist/`; execute o build antes.

## API

Os endpoints ficam sob `/api`. O navegador usa uma sessão opaca aleatória em cookie `HttpOnly`, `SameSite=Lax`, armazenada como hash no SQLite. Senhas são armazenadas com bcrypt. Rotas administrativas verificam o cargo novamente no servidor. Login e cadastro têm limite de tentativas, e operações mutáveis verificam origem e cabeçalho de requisição.

Funcionalidades persistidas:

- cadastro público limitado a e-mails `@senaisp.edu.br`, sem etapa de confirmação; pedidos de função administrativa permanecem sujeitos à aprovação;
- criação/desativação de contas pela administração, troca de senha autenticada no perfil e recuperação de senha por código enviado ao e-mail cadastrado (validade de 15 minutos);
- consulta do acervo, disponibilidade e mapa de salas;
- registro imediato e transacional de empréstimos, com atualização de disponibilidade e data/hora de devolução;
- histórico de devoluções e relatórios CSV administrativos filtráveis por período, aparelho, sala e responsável;
- comprovante individual imprimível para empréstimos, com dados do aparelho, responsável, sala, prazo e status;
- cadastro/edição/remoção de aparelhos nos acervos LMT e Maker e gerenciamento de salas de aula, respeitando referências do histórico;
- atualização do perfil limitada a nome e foto, com imagem otimizada e persistida;
- empréstimos visíveis somente ao responsável e à administração, com alertas de devolução no painel;
- lembretes por e-mail 24 horas antes e ao vencer o prazo, quando o SMTP estiver configurado;
- backups diários automáticos do SQLite, com retenção dos sete arquivos mais recentes;
- bloqueio de sessões de contas desativadas.

## Segurança e implantação

O SQLite é adequado para uma primeira implantação em um único servidor Node.js com volume persistente. A aplicação não está preparada para rodar com disco efêmero, múltiplas réplicas ou em hospedagem apenas estática. Não habilite tráfego público antes de escolher e testar uma arquitetura compatível com a API Express e o armazenamento persistente esperado pelo SQLite.

Para produção, configure `NODE_ENV=production`, `PORT` (se exigido pela plataforma), `DATABASE_PATH` apontando para o volume persistente, `BOOTSTRAP_ADMIN_RF`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_PASSWORD` quando ainda não houver administrador institucional ativo, e HTTPS no domínio. `BOOTSTRAP_ADMIN_ROLE` é opcional e usa `Diretoria` por padrão. SMTP é opcional para iniciar o serviço, mas sem ele a recuperação de senha por e-mail responde com serviço indisponível e os lembretes por e-mail ficam desativados. Quando decidir configurar SMTP, obtenha o host e a porta no painel do provedor, autorize o remetente e crie credenciais se forem exigidas. Cadastre `SMTP_HOST`, `SMTP_PORT` e `SMTP_FROM`; configure também `SMTP_USER` e `SMTP_PASSWORD` juntos quando o provedor exigir autenticação. `SMTP_SECURE=true` habilita TLS direto (normalmente porta 465); para STARTTLS, normalmente use porta 587 e `SMTP_SECURE=false`. Com SMTP configurado, o sistema envia lembretes uma vez 24 horas antes do prazo e uma vez após o atraso. Cadastre credenciais no painel seguro da hospedagem, não no repositório nem no chat. Configure as variáveis diretamente no painel da hospedagem; não envie o `.env` da máquina de desenvolvimento, que pode conter configurações locais como `DEV_ADMIN_RF`. Depois de confirmar o primeiro acesso, remova as variáveis de bootstrap do ambiente. Faça uma implantação de homologação e confirme o envio dos e-mails de recuperação e dos lembretes. Não configure `DEV_ADMIN_RF` nem `EXPOSE_PASSWORD_RESET_CODE` em produção. O endpoint `GET /api/health` pode ser usado como verificação básica de disponibilidade.

Para compatibilidade de atualização, o servidor ainda aceita as variáveis antigas `BOOTSTRAP_ADMIN_RM` e `DEV_ADMIN_RM`, assim como o campo `rm` em requisições antigas. Prefira os nomes novos `*_RF`; se a variável antiga e a nova forem definidas ao mesmo tempo, os valores precisam coincidir. Ao iniciar, bancos existentes migram automaticamente a coluna `users.rm` para `users.rf`, preservando os registros.

Uma migração remove do inventário os registros antigos `Dell Latitude 5420`, `Lenovo ThinkPad E14` e `Samsung Galaxy A54`, junto com os empréstimos associados; os demais aparelhos e históricos permanecem.

O banco recebe um backup ao iniciar a API e a cada 24 horas. Por padrão, os arquivos ficam em `data/backups/`; `BACKUP_DIRECTORY` permite apontar para outro diretório no volume persistente. São mantidos os sete backups mais recentes. Para restaurar, pare a API, copie um backup para um novo arquivo SQLite no volume persistente, atualize `DATABASE_PATH` para esse arquivo e reinicie. Guarde também cópias fora do volume/servidor: os backups locais não protegem contra perda do próprio volume.

Se o servidor receber tráfego por um proxy reverso, configure `TRUST_PROXY_HOPS` com a quantidade exata de proxies confiáveis entre a internet e a API. Deixe a variável vazia quando a API receber conexões diretamente.

Antes de abrir o acesso público, faça uma implantação de homologação e confirme: build e início com `npm ci`, `npm run build` e `npm start`; HTTPS e cookies de sessão no domínio final; envio e uso dos códigos de recuperação e lembretes por SMTP; cadastro e aprovação de funções administrativas; visibilidade restrita dos empréstimos; empréstimo e devolução; persistência depois de reiniciar o serviço; criação e restauração de um backup SQLite; navegação por teclado e uso em telas pequenas. Proteja o volume e os backups, e mantenha `.env` e `data/` fora do controle de versão. Os backups locais não substituem cópias externas. Em desenvolvimento local sem SMTP, o código de recuperação pode ser exibido para servidores vinculados ao loopback; `EXPOSE_PASSWORD_RESET_CODE=true` também permite esse recurso explicitamente em outros hosts locais. Não habilite essa opção em produção. Para múltiplas instâncias, armazenamento efêmero ou alta disponibilidade, será necessário mudar a estratégia de banco/armazenamento.

O primeiro administrador precisa ser provisionado por configuração de ambiente antes que o cadastro público seja habilitado. Não use credenciais de exemplo em produção. Cadastros administrativos posteriores devem ser criados por uma conta autorizada. Como o cadastro público não confirma o e-mail nem verifica a identidade associada ao registro funcional, avalie essa política com a instituição antes de liberar o endereço publicamente. Senhas novas devem ter no mínimo 12 caracteres e no máximo 72 bytes (limite do bcrypt), sem restrição a números ou composição fixa. Na primeira inicialização após esta atualização, contas existentes sem data de troca de senha serão obrigadas a atualizar a senha antes de acessar o sistema; a sessão anterior é invalidada. A recuperação da senha exige um código de seis dígitos enviado ao e-mail institucional cadastrado, válido por 15 minutos e com tentativas limitadas.

Empréstimos são registrados sem aprovação administrativa. A disponibilidade é verificada e atualizada no momento do registro; o horário previsto de devolução deve ser posterior ao horário atual no mesmo dia. Datas e horários são tratados e exibidos no fuso `America/Sao_Paulo`, independente do fuso configurado no servidor ou no computador do usuário. O mapa usa o LMT como local do acervo e organiza as 18 salas de aula em quatro blocos: Kids A (3 salas), Kids B (3), C (2) e D (10). Após dez tentativas falhas de login, o bloqueio dura 30 segundos.
