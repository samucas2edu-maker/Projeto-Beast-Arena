package com.beastarena.jogo;

import com.google.androidbrowserhelper.playbilling.digitalgoods.DigitalGoodsRequestHandler;

/**
 * Serviço que o Chrome chama de dentro do app: liga a Digital Goods API do jogo (js/store.js)
 * ao Google Play Billing (preços, compras pendentes e consumo). O servidor confere cada compra
 * na Google Play antes de entregar (server/payments.js); o aparelho só pede.
 */
public class DelegationService extends com.google.androidbrowserhelper.trusted.DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new DigitalGoodsRequestHandler(getApplicationContext()));
    }
}
