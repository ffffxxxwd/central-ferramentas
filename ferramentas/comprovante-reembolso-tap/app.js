/* ============================================================
   Comprovante de reembolso — TAP Air Portugal
   Sem bibliotecas e sem chamada externa. O estado fica no
   localStorage só desta ferramenta.
   ============================================================ */
(function () {
  "use strict";

  var CHAVE = "comprovante-reembolso-tap-v1";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form");

  /* ---------- máscaras ---------- */

  function soNum(v) { return String(v || "").replace(/\D/g, ""); }

  function mCPF(v) {
    v = soNum(v).slice(0, 11);
    if (v.length > 9) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
    if (v.length > 6) return v.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3");
    if (v.length > 3) return v.replace(/(\d{3})(\d{1,3})/, "$1.$2");
    return v;
  }
  /* dinheiro monta da direita pra esquerda: digita só número */
  function mDinheiro(v) {
    v = soNum(v).slice(0, 12);
    if (!v) return "";
    while (v.length < 3) v = "0" + v;
    return v.slice(0, -2).replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + v.slice(-2);
  }
  var MASC = { cpf: mCPF, dinheiro: mDinheiro };

  /* ---------- como cada status se apresenta ----------
     Mesma tabela do comprovante GAV/WAM: cada status traz a cor, o ícone,
     o título que vai no selo e o parágrafo de aviso que explica o estado. */

  var AVISO_OK = "O valor foi creditado na forma selecionada, conforme confirmação do adquirente. Guarde este comprovante e o número de protocolo para acompanhamento.";
  var AVISO_PROCESSAMENTO = "O reembolso está em processamento. O valor será creditado na forma selecionada assim que o processamento for concluído.";
  var AVISO_ANALISE = "A solicitação está em análise. Após a aprovação, o valor será creditado na forma selecionada.";
  var AVISO_PENDENTE = "A solicitação está pendente de processamento. O valor será creditado após a confirmação.";
  var AVISO_CONGELADO = "O valor permanece congelado em nome do passageiro e não foi creditado. O saldo fica retido até a definição da destinação.";
  var AVISO_BLOQUEADO = "Falha técnica no sistema de pagamentos. Não foi possível concluir o processamento, portanto nenhum valor foi creditado até aqui.";
  var AVISO_NEGADO = "Reembolso não aprovado pelo setor financeiro. Nenhum valor será creditado.";
  var AVISO_CANCELADO = "Esta solicitação de reembolso foi cancelada e nenhum valor será creditado. Se necessário, abra uma nova solicitação.";

  var STATUS = {
    "Efetivado":        { classe: "",       icone: "\u2713", titulo: "Reembolso efetivado",        aviso: AVISO_OK },
    "Aprovado":         { classe: "",       icone: "\u2713", titulo: "Reembolso aprovado",         aviso: AVISO_OK },
    "Concluído":        { classe: "",       icone: "\u2713", titulo: "Reembolso concluído",        aviso: AVISO_OK },
    "Estornado":        { classe: "",       icone: "\u2713", titulo: "Reembolso estornado",        aviso: AVISO_OK },
    "Saldo congelado":  { classe: "frio",   icone: "\u2014", titulo: "Saldo congelado",            aviso: AVISO_CONGELADO },
    "Bloqueado":        { classe: "nao",    icone: "\u2715", titulo: "Reembolso bloqueado",        aviso: AVISO_BLOQUEADO },
    "Em processamento": { classe: "espera", icone: "\u22ef", titulo: "Reembolso em processamento", aviso: AVISO_PROCESSAMENTO },
    "Em análise":       { classe: "espera", icone: "\u22ef", titulo: "Reembolso em análise",       aviso: AVISO_ANALISE },
    "Pendente":         { classe: "espera", icone: "\u22ef", titulo: "Reembolso pendente",         aviso: AVISO_PENDENTE },
    "Negado":           { classe: "nao",    icone: "\u2715", titulo: "Reembolso negado",           aviso: AVISO_NEGADO },
    "Cancelado":        { classe: "morto",  icone: "\u2715", titulo: "Reembolso cancelado",        aviso: AVISO_CANCELADO }
  };

  /* o destino do dinheiro muda conforme a forma escolhida */
  function destinoDoReembolso(forma) {
    if (forma === "Estorno no cartão de compra") {
      var b = $("f_bandeira").value.trim(), f = soNum($("f_final").value).slice(0, 4);
      if (!b && !f) return "";
      return (b ? b + " " : "") + (f ? "final " + f : "");
    }
    if (forma === "PIX") return $("f_pix").value.trim();
    if (forma === "Transferência bancária") {
      var p = [$("f_banco").value.trim(), $("f_agencia").value.trim() && "ag. " + $("f_agencia").value.trim(),
               $("f_conta").value.trim() && "c/c " + $("f_conta").value.trim()].filter(Boolean);
      return p.join(" · ");
    }
    return "";
  }

  function dataBR(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
    var p = v.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function texto(id, v) { var el = $(id); if (el) el.textContent = v == null ? "" : String(v); }

  /* esconde a linha inteira quando o campo está vazio, pra não
     sobrar rótulo solto no comprovante */
  function linha(id, v) {
    var el = $(id);
    if (el) el.hidden = !String(v || "").trim();
  }

  function pintar() {
    Array.prototype.forEach.call(form.querySelectorAll("[data-cp]"), function (el) {
      texto(el.getAttribute("data-cp"), el.value.trim());
    });

    var forma = $("f_forma").value;
    $("boxCartao").classList.toggle("mostra", forma === "Estorno no cartão de compra");
    $("boxPix").classList.toggle("mostra", forma === "PIX");
    $("boxBanco").classList.toggle("mostra", forma === "Transferência bancária");

    texto("c_forma", forma);
    var destino = destinoDoReembolso(forma);
    texto("c_destino", destino);

    var valor = $("f_valor").value.trim();
    texto("c_valor", $("f_moeda").value + " " + (valor || "0,00"));

    var st = $("f_status").value;
    var cfg = STATUS[st] || STATUS["Efetivado"];
    var cp = $("cp");
    cp.classList.remove("espera", "nao", "frio", "morto");
    if (cfg.classe) cp.classList.add(cfg.classe);
    texto("c_check", cfg.icone);
    texto("c_status", cfg.titulo);

    var avStatus = $("c_avisoStatus");
    avStatus.textContent = cfg.aviso || "";
    avStatus.hidden = !cfg.aviso;

    var voo = $("f_voo").value.trim(), dv = dataBR($("f_datavoo").value);
    texto("c_voo", voo + (voo && dv ? " · " : "") + dv);
    texto("c_data", dataBR($("f_data").value));

    var prazo = $("f_prazo").value.trim();
    var aviso = $("c_aviso");
    aviso.textContent = prazo ? "Prazo informado ao passageiro: " + prazo + "." : "";
    aviso.hidden = !prazo;

    var msg = $("f_mensagem").value.trim();
    var elMsg = $("c_mensagem");
    elMsg.textContent = msg;
    elMsg.hidden = !msg;

    ["nome", "cpf", "email", "localizador", "bilhete", "voo", "trecho", "forma", "destino", "protocolo", "data"]
      .forEach(function (k) { linha("l_" + k, ($("c_" + k) || {}).textContent); });
  }

  /* ---------- guardar e recuperar ---------- */

  function salvar() {
    var d = {};
    Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea"), function (el) { d[el.id] = el.value; });
    try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (e) {}
  }

  function recuperar() {
    var bruto;
    try { bruto = localStorage.getItem(CHAVE); } catch (e) { return false; }
    if (!bruto) return false;
    var d;
    try { d = JSON.parse(bruto); } catch (e) { return false; }
    Object.keys(d).forEach(function (id) { var el = $(id); if (el) el.value = d[id]; });
    return true;
  }

  /* ---------- protocolo ---------- */

  function novoProtocolo() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    var seq = String(Math.floor(Math.random() * 9000) + 1000);
    return "TAP-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + seq;
  }

  /* ---------- nome do PDF ---------- */

  function nomeDoArquivo() {
    var nome = $("f_nome").value.trim().replace(/\s+/g, " ")
      .replace(/[\\/:*?"<>|]/g, "");
    var partes = ["Reembolso TAP"];
    if (nome) partes.push(nome);
    var loc = $("f_localizador").value.trim().toUpperCase();
    if (loc) partes.push(loc);
    var d = dataBR($("f_data").value);
    if (d) partes.push(d.replace(/\//g, "-"));
    return partes.join(" - ");
  }

  /* ---------- ligações ---------- */

  form.addEventListener("input", function (ev) {
    var m = ev.target.getAttribute && ev.target.getAttribute("data-mascara");
    if (m && MASC[m]) ev.target.value = MASC[m](ev.target.value);
    pintar(); salvar();
  });
  form.addEventListener("change", function () { pintar(); salvar(); });
  form.addEventListener("submit", function (e) { e.preventDefault(); });

  $("btnProtocolo").addEventListener("click", function () {
    $("f_protocolo").value = novoProtocolo();
    pintar(); salvar();
  });

  $("btnLimpar").addEventListener("click", function () {
    if (!confirm("Limpa o formulário inteiro. Continuar?")) return;
    try { localStorage.removeItem(CHAVE); } catch (e) {}
    location.reload();
  });

  /* O nome sugerido no "Salvar como PDF" vem do título da página do
     TOPO: a ferramenta pode estar num iframe, então troca nos dois. */
  function trocarTitulo(novo) {
    var guardados = [[document, document.title]];
    document.title = novo;
    try {
      if (window.top !== window.self && window.top.document) {
        guardados.push([window.top.document, window.top.document.title]);
        window.top.document.title = novo;
      }
    } catch (e) {}
    return function () { guardados.forEach(function (p) { try { p[0].title = p[1]; } catch (e) {} }); };
  }

  /* Copiar print: rasteriza so o cartao do comprovante e joga no
     clipboard como PNG. Navegador sem ClipboardItem baixa o arquivo. */
  var btnCopiar = $("btnCopiar");
  var ROTULO_COPIAR = btnCopiar.textContent;
  function avisar(txt) {
    btnCopiar.textContent = txt;
    btnCopiar.disabled = true;
    setTimeout(function () { btnCopiar.textContent = ROTULO_COPIAR; btnCopiar.disabled = false; }, 1600);
  }

  function baixarPng(blob) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nomeDoArquivo() + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    avisar("Baixado");
  }

  btnCopiar.addEventListener("click", function () {
    if (typeof html2canvas !== "function") { alert("A biblioteca de imagem não carregou. Recarregue a página."); return; }
    btnCopiar.disabled = true;
    btnCopiar.textContent = "Gerando…";
    html2canvas($("cp"), { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false })
      .then(function (canvas) {
        return new Promise(function (ok) { canvas.toBlob(ok, "image/png"); });
      })
      .then(function (blob) {
        if (!blob) throw new Error("não deu pra gerar a imagem");
        // O Firefox so libera imagem no clipboard em versao recente e
        // exige gesto do usuario; quando recusa, o arquivo baixa sozinho
        // em vez de deixar o botao no vazio.
        if (!(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write)) { baixarPng(blob); return; }
        var item = {}; item["image/png"] = blob;
        return navigator.clipboard.write([new ClipboardItem(item)])
          .then(function () { avisar("Copiado"); })
          .catch(function () { baixarPng(blob); });
      })
      .catch(function (e) {
        btnCopiar.disabled = false;
        btnCopiar.textContent = ROTULO_COPIAR;
        alert("Não deu pra copiar: " + (e && e.message ? e.message : e));
      });
  });

  $("btnPdf").addEventListener("click", function () {
    var devolver = trocarTitulo(nomeDoArquivo());
    var restaurar = function () { devolver(); window.removeEventListener("afterprint", restaurar); };
    window.addEventListener("afterprint", restaurar);
    setTimeout(restaurar, 60000);
    window.print();
  });

  /* ---------- início ---------- */

  // se o arquivo do logo sumir da pasta, cai no wordmark de texto em vez
  // de deixar um icone quebrado no meio do comprovante
  var logo = $("c_logo");
  function semLogo() { logo.style.display = "none"; $("c_marcaTexto").hidden = false; }
  logo.addEventListener("error", semLogo);
  if (logo.complete && !logo.naturalWidth) semLogo();

  /* O html2canvas nao desenha SVG: o "Copiar print" saia sem o logo.
     Entao o SVG e rasterizado uma vez em PNG assim que a pagina abre e o
     <img> passa a apontar pro PNG — o print e a impressao pegam igual. */
  (function rasterizarLogo() {
    if (!window.fetch) return;
    fetch("images/logo-tap.svg?t=" + (window.__t || ""))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (svg) {
        return new Promise(function (ok, falhou) {
          var img = new Image();
          img.onload = function () {
            var L = 664, A = 84;                       // 4x o tamanho exibido
            var cv = document.createElement("canvas");
            cv.width = L; cv.height = A;
            cv.getContext("2d").drawImage(img, 0, 0, L, A);
            ok(cv.toDataURL("image/png"));
          };
          img.onerror = falhou;
          img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
        });
      })
      .then(function (png) { logo.src = png; })
      .catch(function () { /* fica o SVG; so o print perde o logo */ });
  })();

  if (!recuperar()) {
    var h = new Date();
    $("f_data").value = h.getFullYear() + "-" +
      String(h.getMonth() + 1).padStart(2, "0") + "-" + String(h.getDate()).padStart(2, "0");
    $("f_protocolo").value = novoProtocolo();
  }
  if (daURL()) salvar();
  pintar();
})();
