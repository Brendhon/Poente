alter table assistant_messages
    add column reply_locale varchar(5),
    add constraint assistant_messages_reply_locale_check
        check (reply_locale in ('pt-BR', 'en'));
