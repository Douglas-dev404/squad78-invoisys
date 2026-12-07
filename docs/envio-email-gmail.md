# Enviar e-mail pelo Gmail (demo e testes)

O InvoiSys envia e-mail por dois caminhos, escolhidos por `Email__Provedor`: `Brevo` (API HTTP, padrão) e `Smtp` (Gmail, Outlook ou servidor próprio).
Sem credenciais completas, nada sai: o envio de comunicado devolve falha (não finge sucesso) e o link de redefinição de senha vai para o log.

## Gmail em 3 passos
1. Conta Google com **verificação em duas etapas** ativa (myaccount.google.com/security).
2. Gere uma **senha de app** em myaccount.google.com/apppasswords (16 letras). Nunca use a senha da conta.
3. Configure as variáveis (local: `.env`; Azure: App Settings):

```
Email__Provedor=Smtp
Email__SmtpHost=smtp.gmail.com
Email__SmtpPorta=587
Email__SmtpSsl=true
Email__SmtpUsuario=seu.email@gmail.com
Email__SmtpSenha=abcdabcdabcdabcd
Email__NomeRemetente=InvoiSys
```

`Email__Remetente` pode ficar vazio: o Gmail só envia como a própria conta.

## Limites e cuidados
- Gmail pessoal: ~500 e-mails por dia. Serve para demonstração, não para produção.
- O remetente aparece como a conta Gmail; e-mails de teste podem cair em spam na primeira vez.
- A senha de app é segredo: só em variável de ambiente, nunca no repositório ou em log.
- Erro de credencial aparece na tela como "Provedor de e-mail recusou o envio"; o motivo detalhado fica no log da API (sem a senha).
