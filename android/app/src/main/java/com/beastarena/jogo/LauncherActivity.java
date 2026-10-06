package com.beastarena.jogo;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;

import androidx.browser.customtabs.CustomTabsService;

import com.google.androidbrowserhelper.trusted.SessionStore;
import com.google.androidbrowserhelper.trusted.SharedPreferencesTokenStore;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

import java.util.List;

/**
 * Abre o jogo de preferência no Chrome, mesmo que outro navegador seja o padrão do aparelho:
 * as compras da Google Play dentro do app (Digital Goods API) só funcionam nele. Sem um Chrome
 * que abra TWAs, fica a escolha normal da biblioteca (o jogo funciona; as compras, não).
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    static final String CHROME = "com.android.chrome";

    @Override
    protected TwaLauncher createTwaLauncher() {
        return new TwaLauncher(this, chromeAbreTwa() ? CHROME : null,
                SessionStore.makeSessionId(getTaskId()), new SharedPreferencesTokenStore(this));
    }

    private boolean chromeAbreTwa() {
        PackageManager pm = getPackageManager();
        try {
            if (!pm.getApplicationInfo(CHROME, 0).enabled) return false;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
        Intent servico = new Intent(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION).setPackage(CHROME);
        List<ResolveInfo> lista = pm.queryIntentServices(servico, PackageManager.GET_RESOLVED_FILTER);
        for (ResolveInfo r : lista) {
            if (r.filter != null && r.filter.hasCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY)) {
                return true;
            }
        }
        return false;
    }
}
