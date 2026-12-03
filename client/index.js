window.__ModuleLoader__.load({
  id: '@local/dsh-discord-bot',
  factory: function (require) {
    var React = require('react');
    var module = { exports: {} };
    var exports = module.exports;
    var h = React.createElement;
    var useSyncStore = React.useSyncExternalStore || function (subscribe, getSnapshot) {
      var state = React.useState(getSnapshot());
      React.useEffect(function () {
        return subscribe(function () { state[1](getSnapshot()); });
      }, [subscribe, getSnapshot]);
      return state[0];
    };
    var TOKEN_REF = 'DISCORD_TOKEN';
    var QUESTION_ICON = 'data:image/png;base64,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';

    var EMPTY = {
      preset: 'discord-whale',
      provider: '',
      model: '',
      reasoningEffort: '',
      replyTimeoutMs: '120000',
      speechCooldownMs: '30000',
      logLevel: 'info',
      videoPackage: '',
      wakeQuietMs: '15000',
      wakeMaxDelayMs: '90000',
      backfillLimit: '300',
      visionProvider: '',
      visionModel: ''
    };

    var pageStyle = {
      display: 'grid',
      gap: '14px',
      padding: '4px 0 24px',
      color: 'var(--dsw-alias-label-primary)'
    };
    var cardStyle = {
      display: 'grid',
      gap: '13px',
      padding: '14px 16px',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: '12px',
      background: 'color-mix(in srgb, var(--dsw-alias-bg-layer-3) 25%, transparent)'
    };
    var titleStyle = {
      margin: '0',
      fontSize: '18px',
      fontWeight: 650,
      lineHeight: 1.35
    };
    var introStyle = {
      margin: '0',
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '12.5px',
      lineHeight: 1.6
    };
    var sectionTitleStyle = {
      margin: '0',
      fontSize: '13px',
      fontWeight: 650
    };
    var fieldStyle = {
      display: 'grid',
      gap: '6px',
      minWidth: '0',
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '12.5px'
    };
    var inputStyle = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '8px 10px',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: '8px',
      background: 'var(--dsw-alias-bg-layer-2, transparent)',
      color: 'var(--dsw-alias-label-primary)',
      font: 'inherit',
      fontSize: '13px'
    };
    var gridStyle = {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      gap: '12px'
    };
    var rowStyle = {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: '8px'
    };
    var primaryButtonStyle = {
      padding: '7px 12px',
      border: '0',
      borderRadius: '8px',
      background: 'var(--dsw-alias-brand-primary)',
      color: '#fff',
      font: 'inherit',
      fontSize: '12.5px',
      cursor: 'pointer'
    };
    var secondaryButtonStyle = {
      padding: '7px 12px',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: '8px',
      background: 'transparent',
      color: 'var(--dsw-alias-label-primary)',
      font: 'inherit',
      fontSize: '12.5px',
      cursor: 'pointer'
    };
    var successButtonStyle = {
      padding: '7px 12px',
      border: '1px solid #2f9e67',
      borderRadius: '8px',
      background: 'rgba(47, 158, 103, 0.16)',
      color: '#2f9e67',
      font: 'inherit',
      fontSize: '12.5px',
      cursor: 'pointer'
    };
    var hintStyle = {
      margin: '0',
      color: 'var(--dsw-alias-label-tertiary)',
      fontSize: '11.5px',
      lineHeight: 1.5
    };
    var statusStyle = {
      margin: '0',
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '12px',
      lineHeight: 1.5
    };
    var hintIconStyle = {
      display: 'inline-block',
      width: '14px',
      height: '14px',
      borderRadius: '50%',
      cursor: 'help',
      verticalAlign: 'middle'
    };
    var hintBubbleStyle = {
      position: 'absolute',
      top: '18px',
      left: '-4px',
      zIndex: 60,
      width: '260px',
      padding: '8px 10px',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: '8px',
      background: 'var(--dsw-alias-bg-layer-1, #1c1c1c)',
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '11.5px',
      lineHeight: 1.55,
      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.25)',
      whiteSpace: 'normal'
    };
    var fieldLabelStyle = { display: 'inline-flex', alignItems: 'center', gap: '2px' };
    var badgeStyle = {
      padding: '2px 7px',
      borderRadius: '99px',
      border: '1px solid var(--dsw-alias-border-l2)',
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '11px'
    };

    var FIELD_LABELS = {
      preset: 'Agent Preset',
      provider: 'Provider',
      model: 'Model',
      reasoningEffort: 'Reasoning Effort',
      replyTimeoutMs: 'Reply Timeout',
      speechCooldownMs: 'Speech Cooldown',
      logLevel: 'Log Level',
      videoPackage: '影片分析套件',
      wakeQuietMs: 'Wake Quiet',
      wakeMaxDelayMs: 'Wake Max Delay',
      backfillLimit: 'Backfill Limit',
      visionProvider: 'Vision Provider',
      visionModel: 'Vision Model'
    };

    function splitIds(value) {
      return String(value || '')
        .split(/[\s,]+/)
        .map(function (item) { return item.trim(); })
        .filter(Boolean);
    }

    function fromValue(value) {
      var current = value || {};
      return {
        preset: typeof current.preset === 'string' && current.preset ? current.preset : 'discord-whale',
        provider: typeof current.provider === 'string' ? current.provider : '',
        model: typeof current.model === 'string' ? current.model : '',
        reasoningEffort: typeof current.reasoningEffort === 'string' ? current.reasoningEffort : '',
        replyTimeoutMs: String(
          typeof current.replyTimeoutMs === 'number' ? current.replyTimeoutMs : 120000
        ),
        speechCooldownMs: String(
          typeof current.speechCooldownMs === 'number' ? current.speechCooldownMs : 30000
        ),
        logLevel: typeof current.logLevel === 'string' && current.logLevel ? current.logLevel : 'info',
        videoPackage: typeof current.videoPackage === 'string' ? current.videoPackage : '',
        wakeQuietMs: String(
          typeof current.wakeQuietMs === 'number' ? current.wakeQuietMs : 15000
        ),
        wakeMaxDelayMs: String(
          typeof current.wakeMaxDelayMs === 'number' ? current.wakeMaxDelayMs : 90000
        ),
        backfillLimit: String(
          typeof current.backfillLimit === 'number' ? current.backfillLimit : 300
        ),
        visionProvider:
          typeof current.visionProvider === 'string' ? current.visionProvider : '',
        visionModel: typeof current.visionModel === 'string' ? current.visionModel : ''
      };
    }

    function Hint(props) {
      var state = React.useState(false);
      var open = state[0];
      var setOpen = state[1];
      return h(
        'span',
        {
          style: { position: 'relative', display: 'inline-flex', alignItems: 'center', marginLeft: '5px' },
          onMouseEnter: function () { setOpen(true); },
          onMouseLeave: function () { setOpen(false); }
        },
        h('span', {
          tabIndex: 0,
          role: 'img',
          'aria-label': props.text,
          onFocus: function () { setOpen(true); },
          onBlur: function () { setOpen(false); },
          style: hintIconStyle
        },
          h('img', {
            src: QUESTION_ICON,
            alt: '',
            'aria-hidden': 'true',
            draggable: false,
            style: { width: '14px', height: '14px', borderRadius: '50%', display: 'block' }
          })
        ),
        open ? h('span', { role: 'tooltip', style: hintBubbleStyle }, props.text) : null
      );
    }

    function Field(props) {
      return h(
        'label',
        { style: fieldStyle },
        h(
          'span',
          { style: fieldLabelStyle },
          props.label,
          props.hint ? h(Hint, { text: props.hint }) : null
        ),
        props.children,
        props.note ? h('span', { style: hintStyle }, props.note) : null
      );
    }

    function Notice(props) {
      if (!props.notice || !props.notice.text) return null;
      var palettes = {
        success: {
          border: '1px solid #2f9e67',
          background: 'rgba(47, 158, 103, 0.12)',
          color: '#2f9e67'
        },
        error: {
          border: '1px solid #e5484d',
          background: 'rgba(229, 72, 77, 0.12)',
          color: '#e5484d'
        },
        info: {
          border: '1px solid var(--dsw-alias-border-l2)',
          background: 'color-mix(in srgb, var(--dsw-alias-bg-layer-3) 35%, transparent)',
          color: 'var(--dsw-alias-label-secondary)'
        }
      };
      var palette = palettes[props.notice.kind] || palettes.info;
      return h(
        'div',
        {
          role: 'status',
          'aria-live': 'polite',
          style: {
            padding: '10px 12px',
            borderRadius: '9px',
            border: palette.border,
            background: palette.background,
            color: palette.color,
            fontSize: '12.5px',
            lineHeight: 1.5,
            fontWeight: 550
          }
        },
        props.notice.text
      );
    }

    function DiscordBotSection(props) {
      var form = props.form;
      var credentials = props.credentials;
      var subscribe = React.useCallback(function (listener) {
        return form.subscribe(listener);
      }, [form]);
      var read = React.useCallback(function () {
        return form.getSnapshot();
      }, [form]);
      var snapshot = useSyncStore(subscribe, read);

      var draftState = React.useState(EMPTY);
      var draft = draftState[0];
      var setDraft = draftState[1];

      var tokenState = React.useState('');
      var token = tokenState[0];
      var setToken = tokenState[1];

      var tokenInfoState = React.useState({ configured: false, writable: false, loading: true });
      var tokenInfo = tokenInfoState[0];
      var setTokenInfo = tokenInfoState[1];

      var noticeState = React.useState(null);
      var notice = noticeState[0];
      var setNoticeState = noticeState[1];

      var savedState = React.useState(false);
      var saved = savedState[0];
      var setSaved = savedState[1];

      var restartFieldsState = React.useState([]);
      var restartFields = restartFieldsState[0];
      var setRestartFields = restartFieldsState[1];

      var tokenSavedState = React.useState(false);
      var tokenSaved = tokenSavedState[0];
      var setTokenSaved = tokenSavedState[1];

      var busyState = React.useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];

      var catalogState = React.useState({ status: 'loading', groups: [], failures: [], default: null });
      var catalog = catalogState[0];
      var setCatalog = catalogState[1];

      var videoCheckState = React.useState({ status: 'idle', url: '' });
      var videoCheck = videoCheckState[0];
      var setVideoCheck = videoCheckState[1];

      function setNotice(kind, text) {
        setNoticeState({ kind: kind, text: text });
      }

      var cookieState = React.useState('');
      var cookie = cookieState[0];
      var setCookie = cookieState[1];
      var cookieStatusState = React.useState({ kind: 'loading', text: '檢查中' });
      var cookieStatus = cookieStatusState[0];
      var setCookieStatus = cookieStatusState[1];

      function cookieRequest(body) {
        return fetch('/discord-bot/cookies', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body)
        }).then(function (response) {
          return response.json().catch(function () { return null; }).then(function (payload) {
            if (!response.ok || !payload || payload.ok !== true) {
              throw new Error((payload && payload.error) || ('HTTP ' + response.status));
            }
            return payload;
          });
        });
      }

      React.useEffect(function () {
        var cancelled = false;
        cookieRequest({ action: 'status' })
          .then(function (payload) {
            if (!cancelled) {
              setCookieStatus({ kind: payload.configured ? 'ok' : 'idle', text: payload.configured ? '已儲存' : '未儲存' });
            }
          })
          .catch(function (error) {
            if (!cancelled) {
              setCookieStatus({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
            }
          });
        return function () { cancelled = true; };
      }, []);

      async function saveCookies() {
        var value = cookie.trim();
        if (!value) {
          setCookieStatus({ kind: 'error', text: 'Cookies 不能為空。' });
          return;
        }
        setCookieStatus({ kind: 'info', text: '儲存中…' });
        try {
          await cookieRequest({ action: 'set', content: value });
          setCookie('');
          setCookieStatus({ kind: 'ok', text: '已儲存。下一則影片就會用，不用重開。' });
        } catch (error) {
          setCookieStatus({ kind: 'error', text: '儲存失敗：' + (error instanceof Error ? error.message : String(error)) });
        }
      }

      async function clearCookies() {
        setCookieStatus({ kind: 'info', text: '清除中…' });
        try {
          await cookieRequest({ action: 'clear' });
          setCookieStatus({ kind: 'idle', text: '未儲存' });
        } catch (error) {
          setCookieStatus({ kind: 'error', text: '清除失敗：' + (error instanceof Error ? error.message : String(error)) });
        }
      }

      var ytDlpState = React.useState({ status: 'idle', text: '' });
      var ytDlp = ytDlpState[0];
      var setYtDlp = ytDlpState[1];

      async function installYtDlp() {
        setYtDlp({ status: 'running', text: '下載並驗證 yt-dlp 中…（約 40MB）' });
        try {
          var response = await fetch('/discord-bot/ytdlp-install', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: '{}'
          });
          var body = await response.json().catch(function () { return null; });
          if (!response.ok || !body || body.ok !== true) {
            throw new Error((body && body.error) || ('HTTP ' + response.status));
          }
          setYtDlp({ status: 'ok', text: '已安裝 ' + body.asset + ' → ' + body.path + '（SHA-256 已驗證）' });
        } catch (error) {
          setYtDlp({ status: 'failed', text: '安裝失敗：' + (error instanceof Error ? error.message : String(error)) });
        }
      }

      async function runVideoCheck() {
        setVideoCheck(function (previous) {
          return { status: 'running', url: previous.url };
        });
        try {
          var response = await fetch('/discord-bot/video-check', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ package: draft.videoPackage, url: videoCheck.url })
          });
          var body = await response.json().catch(function () { return null; });
          if (!body || !Array.isArray(body.steps)) {
            throw new Error((body && body.error) || ('HTTP ' + response.status));
          }
          setVideoCheck({ status: body.ok ? 'ok' : 'failed', url: videoCheck.url, result: body });
          return body;
        } catch (error) {
          setVideoCheck({
            status: 'failed',
            url: videoCheck.url,
            result: { steps: [{ name: '驗證', ok: false, detail: error instanceof Error ? error.message : String(error) }] }
          });
          return null;
        }
      }

      React.useEffect(function () {
        if (snapshot.status === 'ready') setDraft(fromValue(snapshot.value));
      }, [snapshot.status, snapshot.revision]);

      var refreshToken = React.useCallback(function () {
        return credentials
          .describe([TOKEN_REF])
          .then(function (result) {
            var info = result && result[TOKEN_REF];
            setTokenInfo({
              configured: Boolean(info && info.configured),
              writable: Boolean(info && info.writable),
              loading: false
            });
          })
          .catch(function () {
            setTokenInfo({ configured: false, writable: false, loading: false });
          });
      }, [credentials]);

      React.useEffect(function () {
        void refreshToken();
      }, [refreshToken]);

      var loadCatalog = React.useCallback(async function () {
        setCatalog({ status: 'loading', groups: [], failures: [], default: null });
        try {
          var response = await fetch('/discord-bot/models', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { accept: 'application/json' }
          });
          var body = await response.json().catch(function () { return null; });
          if (!response.ok || !body || body.ok !== true) {
            throw new Error((body && (body.message || body.error)) || ('HTTP ' + response.status));
          }
          var groups = Array.isArray(body.catalog && body.catalog.groups)
            ? body.catalog.groups.filter(function (group) {
                return group && typeof group.id === 'string' && Array.isArray(group.models);
              })
            : [];
          setCatalog({
            status: 'ready',
            groups: groups,
            failures: Array.isArray(body.catalog && body.catalog.failures)
              ? body.catalog.failures
              : [],
            default: body.catalog && body.catalog.default ? body.catalog.default : null
          });
        } catch (error) {
          setCatalog({
            status: 'error',
            groups: [],
            failures: [],
            default: null,
            message: error instanceof Error ? error.message : String(error)
          });
        }
      }, []);

      React.useEffect(function () {
        void loadCatalog();
      }, [loadCatalog]);

      function setField(field, value) {
        setSaved(false);
        setRestartFields([]);
        setNotice(null, '');
        setDraft(function (previous) {
          var next = Object.assign({}, previous);
          next[field] = value;
          return next;
        });
      }

      async function saveSettings() {
        if (snapshot.writable === false) {
          setNotice('error', '此 DSH profile 是唯讀，無法儲存設定。');
          return;
        }
        setBusy(true);
        setSaved(false);
        setNotice('info', '儲存中…');
        try {
          var timeout = Number(draft.replyTimeoutMs);
          if (!Number.isSafeInteger(timeout) || timeout < 5000 || timeout > 600000) {
            throw new Error('Reply timeout 必須是 5000–600000 的整數');
          }
          var cooldown = Number(draft.speechCooldownMs);
          if (!Number.isSafeInteger(cooldown) || cooldown < 0 || cooldown > 600000) {
            throw new Error('Speech cooldown 必須是 0–600000 的整數');
          }
          var wakeQuiet = Number(draft.wakeQuietMs);
          if (!Number.isSafeInteger(wakeQuiet) || wakeQuiet < 5000 || wakeQuiet > 120000) {
            throw new Error('Wake quiet 必須是 5000–120000 的整數');
          }
          var wakeMaxDelay = Number(draft.wakeMaxDelayMs);
          if (!Number.isSafeInteger(wakeMaxDelay) || wakeMaxDelay < 30000 || wakeMaxDelay > 300000) {
            throw new Error('Wake max delay 必須是 30000–300000 的整數');
          }
          var backfillLimit = Number(draft.backfillLimit);
          if (!Number.isSafeInteger(backfillLimit) || backfillLimit < 0 || backfillLimit > 1000) {
            throw new Error('Backfill limit 必須是 0–1000 的整數');
          }

          var values = [
            ['preset', draft.preset.trim() || 'discord-whale'],
            ['provider', draft.provider.trim()],
            ['model', draft.model.trim()],
            ['reasoningEffort', draft.reasoningEffort || ''],
            ['replyTimeoutMs', timeout],
            ['speechCooldownMs', cooldown],
            ['logLevel', draft.logLevel || 'info'],
            ['videoPackage', draft.videoPackage.trim()],
            ['wakeQuietMs', wakeQuiet],
            ['wakeMaxDelayMs', wakeMaxDelay],
            ['backfillLimit', backfillLimit],
            ['visionProvider', draft.visionProvider.trim()],
            ['visionModel', draft.visionModel.trim()]
          ];

          var before = fromValue(snapshot.value);
          var changed = [];
          for (var index = 0; index < values.length; index += 1) {
            var field = values[index][0];
            var next = values[index][1];
            if (String(before[field] ?? '') !== String(next ?? '')) changed.push(field);
            var accepted = await form.set(field, next);
            if (!accepted) throw new Error('Host 拒絕寫入 ' + field);
          }

          setSaved(true);
          setRestartFields(changed);
          if (changed.length === 0) {
            setNotice('success', '沒有設定變更。');
          } else {
            setNotice('success', '設定已儲存。');
          }
        } catch (error) {
          setNotice('error', '儲存失敗：' + (error instanceof Error ? error.message : String(error)));
        } finally {
          setBusy(false);
        }
      }

      async function saveToken() {
        var value = token.trim();
        if (!value) {
          setNotice('error', 'Token 不能為空。');
          return;
        }
        setBusy(true);
        setTokenSaved(false);
        setNotice('info', 'Token 儲存中…');
        try {
          await credentials.set(TOKEN_REF, value);
          setToken('');
          setTokenSaved(true);
          await refreshToken();
          setNotice('success', 'Token 已儲存到 DSH credentials。重啟 DSH 後才會重新連線。');
        } catch (error) {
          setNotice('error', 'Token 儲存失敗：' + (error instanceof Error ? error.message : String(error)));
        } finally {
          setBusy(false);
        }
      }

      async function clearToken() {
        setBusy(true);
        setTokenSaved(false);
        setNotice('info', '清除 Token 中…');
        try {
          await credentials.unset(TOKEN_REF);
          await refreshToken();
          setNotice('success', 'Token 已清除。');
        } catch (error) {
          setNotice('error', 'Token 清除失敗：' + (error instanceof Error ? error.message : String(error)));
        } finally {
          setBusy(false);
        }
      }

      var containerState = React.useState({ status: 'idle', detail: null, error: '' });
      var container = containerState[0];
      var setContainer = containerState[1];

      var refreshContainer = React.useCallback(function (probe) {
        setContainer({ status: 'loading', detail: null, error: '' });
        var request = probe
          ? fetch('/discord-bot/container/refresh', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: '{}'
            })
          : fetch('/discord-bot/container', { credentials: 'same-origin' });
        request
          .then(function (response) {
            return response.json().then(function (body) {
              if (!response.ok || body.ok === false) {
                throw new Error(body && body.error ? String(body.error) : 'HTTP ' + response.status);
              }
              setContainer({ status: 'ready', detail: body.status, error: '' });
            });
          })
          .catch(function (error) {
            setContainer({
              status: 'error',
              detail: null,
              error: error instanceof Error ? error.message : String(error)
            });
          });
      }, []);

      React.useEffect(function () {
        refreshContainer(false);
      }, [refreshContainer]);

      var healthState = React.useState({ status: 'loading', checks: [], error: '' });
      var health = healthState[0];
      var setHealth = healthState[1];

      var refreshHealth = React.useCallback(function (probe) {
        setHealth(function (previous) {
          return { status: 'loading', checks: previous.checks, error: '' };
        });
        return fetch(probe ? '/discord-bot/health?probe=1' : '/discord-bot/health', {
          credentials: 'same-origin'
        })
          .then(function (response) {
            return response.json().then(function (body) {
              if (!response.ok) {
                throw new Error(body && body.error ? String(body.error) : 'HTTP ' + response.status);
              }
              setHealth({
                status: 'ready',
                checks: Array.isArray(body.checks) ? body.checks : [],
                error: ''
              });
            });
          })
          .catch(function (error) {
            setHealth({
              status: 'error',
              checks: [],
              error: error instanceof Error ? error.message : String(error)
            });
          });
      }, []);

      React.useEffect(function () {
        refreshHealth(false);
      }, [refreshHealth]);

      async function runFullCheck() {
        await refreshHealth(true);
        if (draft.videoPackage.trim() === '') {
          setVideoCheck(function (previous) {
            return { status: 'idle', url: previous.url };
          });
          return;
        }
        await runVideoCheck();
      }

      var displayChecks = health.checks.map(function (check) {
        if (check.id === 'video' && videoCheck.status === 'failed') {
          return {
            id: check.id,
            label: check.label,
            state: 'warn',
            detail: '分析流程驗證失敗，詳見步驟'
          };
        }
        return check;
      });

      function healthColor(state) {
        return state === 'ok' ? '#2f9e67' : state === 'warn' ? '#d9a400' : '#e5484d';
      }

      function healthLabel(state) {
        return state === 'ok' ? '正常' : state === 'warn' ? '注意' : '異常';
      }

      var providerGroups = catalog.status === 'ready' ? catalog.groups : [];
      var visionGroup = providerGroups.find(function (group) {
        return group.id === draft.visionProvider;
      });
      var visionOptions = visionGroup && Array.isArray(visionGroup.models)
        ? visionGroup.models
        : [];

      var selectedGroup = providerGroups.find(function (group) {
        return group.id === draft.provider;
      });
      var modelOptions = selectedGroup && Array.isArray(selectedGroup.models)
        ? selectedGroup.models
        : [];
      var selectedModel = modelOptions.find(function (model) {
        return model.id === draft.model;
      });
      var catalogEfforts = selectedModel && selectedModel.reasoning && Array.isArray(selectedModel.reasoning.efforts)
        ? selectedModel.reasoning.efforts
        : [];
      var effortChoices = catalogEfforts.length > 0
        ? catalogEfforts
        : [
            { id: 'off', name: 'off' },
            { id: 'low', name: 'low' },
            { id: 'high', name: 'high' },
            { id: 'max', name: 'max' }
          ];

      if (snapshot.status === 'unavailable') {
        return h(
          'div',
          { style: pageStyle },
          h('h2', { style: titleStyle }, 'Discord Bot'),
          h('p', { style: introStyle }, '這個 DSH 沒有提供 discord-bot 設定 namespace。請確認 plugin 已載入。')
        );
      }

      if (snapshot.status !== 'ready') {
        return h(
          'div',
          { style: pageStyle },
          h('h2', { style: titleStyle }, 'Discord Bot'),
          h('p', { style: introStyle }, '正在載入 Discord Bot 設定…')
        );
      }

      return h(
        'div',
        { style: pageStyle },
        h('div', null,
          h('h2', { style: titleStyle }, 'Discord Bot'),
          h('p', { style: introStyle },
            '把 Discord 頻道接到本地 DSH session。'
          )
        ),
        h(Notice, {
          notice: notice || (snapshot.writable === false
            ? { kind: 'error', text: '此 DSH profile 目前是唯讀，無法儲存設定。' }
            : null)
        }),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '系統狀態'),
          h('p', { style: hintStyle },
            '按一次就依序檢查三項，並跑一次 yt-dlp → 分析流程。',
            h(Hint, { text: '分析流程會真的抓一支影片跑 mcp-video-analyzer；首次下載套件約 1–3 分鐘。只看狀態可按重新整理。' })
          ),
          health.status === 'error'
            ? h('p', { style: Object.assign({}, statusStyle, { color: '#e5484d' }) },
                '讀取失敗：' + health.error)
            : displayChecks.length === 0
              ? h('p', { style: statusStyle }, '檢查中…')
              : h('div', { style: { display: 'grid', gap: '6px' } },
                  displayChecks.map(function (check) {
                    return h('p', {
                      key: check.id,
                      style: Object.assign({}, statusStyle, {
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'baseline'
                      })
                    },
                      h('span', {
                        style: Object.assign({}, badgeStyle, { color: healthColor(check.state) })
                      }, healthLabel(check.state)),
                      h('span', null, check.label + '：' + check.detail)
                    );
                  })
                ),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button',
              disabled: health.status === 'loading' || videoCheck.status === 'running',
              onClick: function () { void runFullCheck(); },
              style: secondaryButtonStyle
            }, health.status === 'loading' || videoCheck.status === 'running'
              ? '檢查中…（首次約 1–3 分鐘）'
              : '全部重新檢查（含分析流程）')
          ),
          videoCheck.result
            ? h('ul', { style: Object.assign({}, statusStyle, { paddingLeft: '18px' }) },
                videoCheck.result.steps.map(function (step, index) {
                  return h('li', { key: index, style: { color: step.ok ? '#2f9e67' : '#e5484d' } },
                    (step.ok ? '✓ ' : '✗ ') + step.name + '：' + step.detail);
                })
              )
            : null
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, 'Discord 連線'),
          h('div', { style: rowStyle },
            h('input', {
              type: 'password',
              value: token,
              autoComplete: 'new-password',
              placeholder: tokenInfo.configured ? '已設定；輸入新 token 可覆蓋' : 'Discord bot token',
              onChange: function (event) {
                setToken(event.target.value);
                setTokenSaved(false);
                setNotice(null, '');
              },
              style: Object.assign({}, inputStyle, { flex: '1 1 260px' })
            }),
            h('button', {
              type: 'button',
              disabled: busy || token.trim() === '' || tokenInfo.loading || tokenInfo.writable === false,
              onClick: saveToken,
              style: tokenSaved ? successButtonStyle : primaryButtonStyle
            }, tokenSaved ? 'Token 已儲存 ✓' : '儲存 Token'),
            h('button', {
              type: 'button',
              disabled: busy || !tokenInfo.configured,
              onClick: clearToken,
              style: secondaryButtonStyle
            }, '清除'),
            h('span', { style: badgeStyle },
              tokenInfo.loading
                ? '檢查中'
                : tokenInfo.configured
                  ? '已設定'
                  : tokenInfo.writable === false
                    ? 'credentials 唯讀'
                    : '未設定'
            )
          ),
          h('p', { style: hintStyle },
            '儲存後需重啟 DSH 才會重新連線。',
            h(Hint, {
              text: 'Token 由 DSH credentials 管理，不寫入 cordis.patch.yml。讀取預設關閉：具管理員權限的使用者在頻道輸入 /deeplook 開啟，/deeplook mode:off 關閉。bot 只能看到其身分組有權限的頻道。'
            })
          )
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '模型'),
          h('p', { style: hintStyle },
            '留空使用 DSH 預設模型。',
            h(Hint, { text: '設定的 provider / model / reasoning effort 會在每次回覆前套用到該頻道的 session。' })
          ),
          h('div', { style: gridStyle },
            h(Field, {
              label: 'Provider',
              hint: catalog.status === 'ready'
                ? '選項來自 DSH model catalog。'
                : catalog.status === 'loading'
                  ? '正在讀取模型目錄…'
                  : '模型目錄讀取失敗，改為手動輸入。'
            },
              catalog.status === 'ready'
                ? h('select', {
                    value: draft.provider,
                    onChange: function (event) {
                      setField('provider', event.target.value);
                      setField('model', '');
                      setField('reasoningEffort', '');
                    },
                    style: inputStyle
                  },
                    h('option', { value: '' }, 'DSH 預設'),
                    draft.provider && !providerGroups.some(function (group) { return group.id === draft.provider; })
                      ? h('option', { value: draft.provider }, draft.provider + '（目前設定）')
                      : null,
                    providerGroups.map(function (group) {
                      return h('option', { key: group.id, value: group.id }, group.name || group.id);
                    })
                  )
                : h('input', {
                    value: draft.provider,
                    placeholder: 'dsh-opencode-go',
                    onChange: function (event) { setField('provider', event.target.value); },
                    style: inputStyle
                  })
            ),
            h(Field, {
              label: 'Model',
              hint: draft.provider === ''
                ? '先選 provider；留空使用 DSH 預設。'
                : '選項來自該 provider 的 catalog；留空使用 provider 預設。'
            },
              catalog.status === 'ready' && draft.provider !== ''
                ? h('select', {
                    value: draft.model,
                    onChange: function (event) {
                      setField('model', event.target.value);
                      setField('reasoningEffort', '');
                    },
                    style: inputStyle
                  },
                    h('option', { value: '' }, 'Provider 預設'),
                    draft.model && !modelOptions.some(function (model) { return model.id === draft.model; })
                      ? h('option', { value: draft.model }, draft.model + '（目前設定）')
                      : null,
                    modelOptions.map(function (model) {
                      return h('option', { key: model.id, value: model.id }, model.name || model.id);
                    })
                  )
                : h('input', {
                    value: draft.model,
                    placeholder: draft.provider === '' ? '先選 provider' : 'deepseek-v4.1-flash',
                    disabled: catalog.status === 'ready' && draft.provider === '',
                    onChange: function (event) { setField('model', event.target.value); },
                    style: inputStyle
                  })
            ),
            h(Field, {
              label: 'Reasoning Effort',
              hint: '依目前 model 的 catalog 提供；沒有 effort metadata 時使用通用選項。'
            },
              h('select', {
                value: draft.reasoningEffort,
                onChange: function (event) { setField('reasoningEffort', event.target.value); },
                style: inputStyle
              },
                h('option', { value: '' }, '預設'),
                draft.reasoningEffort && !effortChoices.some(function (effort) { return effort.id === draft.reasoningEffort; })
                  ? h('option', { value: draft.reasoningEffort }, draft.reasoningEffort + '（目前設定）')
                  : null,
                effortChoices.map(function (effort) {
                  return h('option', { key: effort.id, value: effort.id }, effort.name || effort.id);
                })
              )
            )
          ),
          h('div', { style: rowStyle },
            catalog.status === 'loading'
              ? h('p', { style: hintStyle }, '正在讀取模型目錄…')
              : catalog.status === 'error'
                ? h('p', { style: hintStyle },
                    '讀取失敗：' + (catalog.message || 'unknown') + '（改用手動輸入）')
                : h('p', { style: hintStyle },
                    '模型目錄已載入',
                    h(Hint, {
                      text: 'providers：' + providerGroups.length +
                        (catalog.failures.length > 0
                          ? '；讀取失敗：' + catalog.failures.length + ' 個'
                          : '') +
                        (catalog.default
                          ? '；系統預設：' + [catalog.default.provider, catalog.default.model, catalog.default.reasoningEffort].filter(Boolean).join(' / ')
                          : '')
                    })
                  ),
            h('button', {
              type: 'button',
              disabled: catalog.status === 'loading',
              onClick: loadCatalog,
              style: secondaryButtonStyle
            }, catalog.status === 'loading' ? '讀取中…' : '重新讀取模型')
          )
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '影片分析'),
          h('p', { style: hintStyle },
            '留空 = 關閉。',
            h(Hint, {
              text: '填入後，頻道裡的影片連結或上傳影片會在背景分析，完成後以「回應訊息」回覆原訊息，不會卡住一般對話。套件以 npx 執行、不修改原始碼；YouTube / Bilibili 需要 yt-dlp，按下方按鈕安裝。'
            })
          ),
          h('div', { style: gridStyle },
            h(Field, {
              label: '影片分析 MCP 套件',
              hint: 'npm 套件名稱或 skills id，例如 guimatheus92/mcp-video-analyzer 或 mcp-video-analyzer@0.11.0。'
            },
              h('input', {
                value: draft.videoPackage,
                placeholder: 'guimatheus92/mcp-video-analyzer',
                onChange: function (event) {
                  setField('videoPackage', event.target.value);
                  setVideoCheck(function (previous) { return { status: 'idle', url: previous.url }; });
                },
                style: inputStyle
              })
            ),
            h(Field, { label: '驗證用影片網址（選填）', hint: '留空使用 19 秒的公開 YouTube 影片。' },
              h('input', {
                value: videoCheck.url,
                placeholder: 'https://www.youtube.com/watch?v=…',
                onChange: function (event) {
                  var url = event.target.value;
                  setVideoCheck(function (previous) { return Object.assign({}, previous, { url: url }); });
                },
                style: inputStyle
              })
            )
          ),
          h(Field, {
            label: 'YouTube cookies（選填）',
            hint: 'Netscape 格式 cookies.txt，只存在本機 youtube-cookies.txt、不寫入設定檔；用來降低 YouTube 429。'
          },
            h('textarea', {
              value: cookie,
              rows: 4,
              placeholder: cookieStatus.kind === 'ok' ? '已儲存；貼上新內容可覆蓋' : '# Netscape HTTP Cookie File',
              onChange: function (event) {
                setCookie(event.target.value);
                setCookieSaved(false);
              },
              style: Object.assign({}, inputStyle, { fontFamily: 'ui-monospace, monospace', resize: 'vertical' })
            })
          ),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button',
              disabled: cookieStatus.text === '儲存中…' || cookie.trim() === '',
              onClick: saveCookies,
              style: Object.assign({}, cookieStatus.kind === 'ok' ? successButtonStyle : primaryButtonStyle, cookie.trim() === '' ? { opacity: 0.55 } : {})
            }, cookieStatus.kind === 'ok' && cookie.trim() === '' ? 'Cookies 已儲存 ✓' : '儲存 Cookies'),
            h('button', {
              type: 'button',
              disabled: cookieStatus.kind !== 'ok',
              onClick: clearCookies,
              style: secondaryButtonStyle
            }, '清除 Cookies'),
            h('span', { style: Object.assign({}, badgeStyle, { color: cookieStatus.kind === 'error' ? '#e5484d' : cookieStatus.kind === 'ok' ? '#2f9e67' : undefined }) },
              cookieStatus.text
            )
          ),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button',
              disabled: ytDlp.status === 'running',
              onClick: installYtDlp,
              style: ytDlp.status === 'ok' ? successButtonStyle : secondaryButtonStyle
            }, ytDlp.status === 'running' ? '安裝中…' : ytDlp.status === 'ok' ? 'yt-dlp 已安裝 ✓' : '安裝／更新 yt-dlp')
          ),
          ytDlp.text
            ? h('p', { style: Object.assign({}, statusStyle, { color: ytDlp.status === 'failed' ? '#e5484d' : ytDlp.status === 'ok' ? '#2f9e67' : undefined }) }, ytDlp.text)
            : null,
          h('p', { style: statusStyle }, 'yt-dlp → 分析流程的驗證已移到上方「系統狀態」。')
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '圖片分析'),
          h('p', { style: hintStyle },
            '留空 = 關閉。填入後，圖片附件與直鏈圖片／GIF 連結會在背景用多模態模型分析。',
            h(Hint, {
              text: '需要支援圖片輸入的模型；只支援直鏈（.png/.jpg/.jpeg/.webp/.gif），tenor/giphy 頁面不解析。GIF 只取第一幀。'
            })
          ),
          h('div', { style: gridStyle },
            h(Field, {
              label: 'Vision Provider',
              hint: catalog.status === 'ready'
                ? '選項來自 DSH model catalog；選「停用」就不做圖片分析。'
                : '模型目錄讀取失敗，改為手動輸入。'
            },
              catalog.status === 'ready'
                ? h('select', {
                    value: draft.visionProvider,
                    onChange: function (event) {
                      setField('visionProvider', event.target.value);
                      setField('visionModel', '');
                    },
                    style: inputStyle
                  },
                    h('option', { value: '' }, '停用（不分析）'),
                    draft.visionProvider && !providerGroups.some(function (group) {
                      return group.id === draft.visionProvider;
                    })
                      ? h('option', { value: draft.visionProvider }, draft.visionProvider + '（目前設定）')
                      : null,
                    providerGroups.map(function (group) {
                      return h('option', { key: group.id, value: group.id }, group.name || group.id);
                    })
                  )
                : h('input', {
                    value: draft.visionProvider,
                    placeholder: 'dsh-opencode-go',
                    onChange: function (event) { setField('visionProvider', event.target.value); },
                    style: inputStyle
                  })
            ),
            h(Field, {
              label: 'Vision Model',
              hint: '支援圖片輸入的模型；provider 與 model 都選才會啟用。'
            },
              catalog.status === 'ready' && draft.visionProvider !== ''
                ? h('select', {
                    value: draft.visionModel,
                    onChange: function (event) { setField('visionModel', event.target.value); },
                    style: inputStyle
                  },
                    h('option', { value: '' }, '請選擇模型'),
                    draft.visionModel && !visionOptions.some(function (model) {
                      return model.id === draft.visionModel;
                    })
                      ? h('option', { value: draft.visionModel }, draft.visionModel + '（目前設定）')
                      : null,
                    visionOptions.map(function (model) {
                      return h('option', { key: model.id, value: model.id }, model.name || model.id);
                    })
                  )
                : h('input', {
                    value: draft.visionModel,
                    placeholder: draft.visionProvider === '' ? '先選 provider' : 'gpt-6-luna',
                    disabled: catalog.status === 'ready' && draft.visionProvider === '',
                    onChange: function (event) { setField('visionModel', event.target.value); },
                    style: inputStyle
                  })
            )
          )
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '容器'),
          h('p', { style: hintStyle },
            '模型在頻道 workspace 裡執行程式與讀寫檔案的沙箱。',
            h(Hint, {
              text: '找不到可用的 Podman 或 Docker 時，container 工具會停用；bot 仍可正常對話。'
            })
          ),
          container.status === 'error'
            ? h('p', { style: Object.assign({}, statusStyle, { color: '#e5484d' }) },
                '讀取失敗：' + container.error)
            : h('p', { style: statusStyle }, '狀態與引擎詳見上方「系統狀態」。'),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button',
              disabled: container.status === 'loading' || health.status === 'loading',
              onClick: function () {
                refreshHealth(true).then(function () { refreshContainer(false); });
              },
              style: secondaryButtonStyle
            }, container.status === 'loading' ? '偵測中…' : '重新偵測')
          )
        ),
        h('section', { style: cardStyle },
          h('h3', { style: sectionTitleStyle }, '進階'),
          h('div', { style: gridStyle },
            h(Field, {
              label: 'Reply Timeout (ms)',
              hint: '等待一輪回覆完成的毫秒數（5000–600000）。預設 120000。'
            },
              h('input', {
                type: 'number',
                min: 5000,
                max: 600000,
                value: draft.replyTimeoutMs,
                onChange: function (event) { setField('replyTimeoutMs', event.target.value); },
                style: inputStyle
              })
            ),
            h(Field, {
              label: 'Speech Cooldown (ms)',
              note: '0 = 關閉；只抑制非 @／非回覆的發言。'
            },
              h('input', {
                type: 'number',
                min: 0,
                max: 600000,
                step: 1000,
                value: draft.speechCooldownMs,
                onChange: function (event) { setField('speechCooldownMs', event.target.value); },
                style: inputStyle
              })
            ),
            h(Field, {
              label: 'Log Level',
              hint: 'Host plugin 的 log level；debug 會記錄較多細節，適合排查問題。'
            },
              h('select', {
                value: draft.logLevel,
                onChange: function (event) { setField('logLevel', event.target.value); },
                style: inputStyle
              },
                h('option', { value: 'debug' }, 'debug'),
                h('option', { value: 'info' }, 'info'),
                h('option', { value: 'warn' }, 'warn'),
                h('option', { value: 'error' }, 'error')
              )
            ),
            h(Field, {
              label: 'Wake Quiet (ms)',
              hint: '最後一則訊息後多久沒有新訊息，才把累積的事件交給模型。'
            },
              h('input', {
                type: 'number',
                min: 5000,
                max: 120000,
                step: 1000,
                value: draft.wakeQuietMs,
                onChange: function (event) { setField('wakeQuietMs', event.target.value); },
                style: inputStyle
              })
            ),
            h(Field, {
              label: 'Wake Max Delay (ms)',
              hint: '從第一則待處理事件起算的最長等待；超過就強制喚醒。'
            },
              h('input', {
                type: 'number',
                min: 30000,
                max: 300000,
                step: 1000,
                value: draft.wakeMaxDelayMs,
                onChange: function (event) { setField('wakeMaxDelayMs', event.target.value); },
                style: inputStyle
              })
            ),
            h(Field, {
              label: 'Backfill Limit',
              hint: '重啟後每個頻道最多補抓幾則離線訊息；0 代表關閉補抓。'
            },
              h('input', {
                type: 'number',
                min: 0,
                max: 1000,
                step: 50,
                value: draft.backfillLimit,
                onChange: function (event) { setField('backfillLimit', event.target.value); },
                style: inputStyle
              })
            ),
            h(Field, {
              label: 'Agent Preset',
              hint: '每個頻道 session 使用的 DSH agent preset；預設 discord-whale。'
            },
              h('input', {
                value: draft.preset,
                placeholder: 'discord-whale',
                onChange: function (event) { setField('preset', event.target.value); },
                style: inputStyle
              })
            )
          )
        ),
        h('div', { style: rowStyle },
          h('button', {
            type: 'button',
            disabled: busy || snapshot.writable === false,
            onClick: saveSettings,
            style: saved ? successButtonStyle : primaryButtonStyle
          }, saved ? '已儲存 ✓' : busy ? '儲存中…' : '儲存設定'),
          restartFields.length > 0
            ? h('span', { style: Object.assign({}, statusStyle, { color: '#d97706' }) },
                '需重啟 DSH 才會套用：' +
                  restartFields.map(function (field) {
                    return FIELD_LABELS[field] || field;
                  }).join('、'))
            : snapshot.writable === false
              ? h('span', { style: statusStyle }, 'profile 唯讀')
              : saved
                ? h('span', { style: statusStyle }, '已寫入 profile')
                : null
        )
      );
    }

    var inject = ['slots', 'remote', 'remote.credentials', 'configForms'];

    function apply(ctx) {
      ctx.slots.inject('settings.section', function () {
        var form = ctx.configForms.get('discord-bot');
        var credentials = ctx.remote.credentials;
        return ctx.slots.register({
          name: 'settings.section',
          id: 'discord-bot',
          order: 30,
          label: function () { return 'Discord Bot'; },
          inject: function () {
            return { form: form, credentials: credentials };
          }
        }, DiscordBotSection);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
