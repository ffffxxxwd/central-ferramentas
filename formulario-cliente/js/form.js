/* ============================================================
   Formulário do cliente — comportamento
   Sem bibliotecas e sem chamada externa: tudo roda no navegador
   do cliente. O envio em si é o POST do Netlify Forms.
   ============================================================ */
(function () {
  "use strict";

  var form = document.querySelector("form[data-formulario]");
  if (!form) return;

  /* ---------- máscaras ---------- */

  function soNumero(v) { return String(v || "").replace(/\D/g, ""); }

  function mascaraCPF(v) {
    v = soNumero(v).slice(0, 11);
    if (v.length > 9) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
    if (v.length > 6) return v.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3");
    if (v.length > 3) return v.replace(/(\d{3})(\d{1,3})/, "$1.$2");
    return v;
  }

  function mascaraTelefone(v) {
    v = soNumero(v).slice(0, 11);
    if (v.length > 10) return v.replace(/(\d{2})(\d{5})(\d{1,4})/, "($1) $2-$3");
    if (v.length > 6) return v.replace(/(\d{2})(\d{4})(\d{1,4})/, "($1) $2-$3");
    if (v.length > 2) return v.replace(/(\d{2})(\d{1,5})/, "($1) $2");
    if (v.length > 0) return "(" + v;
    return v;
  }

  function mascaraCEP(v) {
    v = soNumero(v).slice(0, 8);
    return v.length > 5 ? v.replace(/(\d{5})(\d{1,3})/, "$1-$2") : v;
  }

  /* Dinheiro: o cliente digita só os números e o campo vai se formando
     da direita pra esquerda. Evita a dúvida de ponto x vírgula. */
  function mascaraDinheiro(v) {
    v = soNumero(v).slice(0, 11);
    if (!v) return "";
    while (v.length < 3) v = "0" + v;
    var centavos = v.slice(-2);
    var inteiro = v.slice(0, -2).replace(/^0+(?=\d)/, "");
    return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + centavos;
  }

  var MASCARAS = { cpf: mascaraCPF, telefone: mascaraTelefone, cep: mascaraCEP, dinheiro: mascaraDinheiro };

  Array.prototype.forEach.call(form.querySelectorAll("[data-mascara]"), function (el) {
    var fn = MASCARAS[el.getAttribute("data-mascara")];
    if (!fn) return;
    el.addEventListener("input", function () {
      var antes = el.value;
      el.value = fn(antes);
    });
  });

  /* ---------- validação ---------- */

  function cpfValido(valor) {
    var c = soNumero(valor);
    if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    var i, soma, resto;
    for (var j = 9; j <= 10; j++) {
      soma = 0;
      for (i = 0; i < j; i++) soma += parseInt(c.charAt(i), 10) * (j + 1 - i);
      resto = (soma * 10) % 11;
      if (resto === 10) resto = 0;
      if (resto !== parseInt(c.charAt(j), 10)) return false;
    }
    return true;
  }

  function campoDe(el) { return el.closest(".campo") || el.parentNode; }

  function marcarErro(el, texto) {
    var campo = campoDe(el);
    campo.classList.add("ruim");
    var msg = campo.querySelector(":scope > .msg-erro");
    if (!msg) {
      msg = document.createElement("p");
      msg.className = "msg-erro";
      campo.appendChild(msg);
    }
    msg.textContent = texto;
  }

  function limparErro(el) {
    var campo = campoDe(el);
    campo.classList.remove("ruim");
  }

  /* Campo escondido não é cobrado: quem não é casado não preenche cônjuge. */
  function visivel(el) {
    return !!(el.offsetParent || el.offsetWidth || el.offsetHeight);
  }

  function validar() {
    var problemas = [];

    Array.prototype.forEach.call(form.querySelectorAll("[data-obrig]"), function (el) {
      limparErro(el);
      if (!visivel(el)) return;
      if (!String(el.value || "").trim()) {
        marcarErro(el, "Preencha este campo.");
        problemas.push(el);
      }
    });

    Array.prototype.forEach.call(form.querySelectorAll("[data-mascara='cpf']"), function (el) {
      if (!visivel(el) || !String(el.value || "").trim()) return;
      if (!cpfValido(el.value)) {
        marcarErro(el, "Esse CPF não confere. Confira os números.");
        problemas.push(el);
      }
    });

    Array.prototype.forEach.call(form.querySelectorAll("input[type='email']"), function (el) {
      if (!visivel(el) || !String(el.value || "").trim()) return;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) {
        marcarErro(el, "E-mail incompleto.");
        problemas.push(el);
      }
    });

    Array.prototype.forEach.call(form.querySelectorAll("[data-obrig-grupo]"), function (grupo) {
      grupo.classList.remove("ruim");
      if (!visivel(grupo)) return;
      if (!grupo.querySelector("input:checked")) {
        marcarErro(grupo.querySelector("input"), grupo.getAttribute("data-obrig-grupo") || "Marque pelo menos uma opção.");
        problemas.push(grupo.querySelector("input"));
      }
    });

    return problemas;
  }

  /* ---------- trechos que aparecem conforme a resposta ---------- */

  /* data-mostra-se="nome-do-campo:valor1|valor2" */
  function aplicarCondicionais() {
    Array.prototype.forEach.call(form.querySelectorAll("[data-mostra-se]"), function (alvo) {
      var regra = alvo.getAttribute("data-mostra-se").split(":");
      var nome = regra[0];
      var aceitos = (regra[1] || "").split("|");
      var campos = form.querySelectorAll('[name="' + nome + '"]');
      var valores = [];

      Array.prototype.forEach.call(campos, function (c) {
        if (c.type === "checkbox" || c.type === "radio") {
          if (c.checked) valores.push(c.value);
        } else if (String(c.value || "").trim()) {
          valores.push(c.value);
        }
      });

      var mostrar = valores.some(function (v) { return aceitos.indexOf(v) >= 0; });
      alvo.classList.toggle("mostra", mostrar);
    });
  }

  form.addEventListener("change", aplicarCondicionais);
  form.addEventListener("input", function (ev) {
    if (ev.target.closest(".campo.ruim")) limparErro(ev.target);
  });
  aplicarCondicionais();

  /* ---------- envio ---------- */

  var aviso = form.querySelector(".aviso-topo");
  var botao = form.querySelector(".enviar");

  form.addEventListener("submit", function (ev) {
    var problemas = validar();
    if (problemas.length) {
      ev.preventDefault();
      if (aviso) {
        /* "corrigir" e nao "preencher": o campo pode estar cheio e errado,
           como um CPF com digito trocado. */
        aviso.textContent = problemas.length === 1
          ? "Falta 1 campo pra corrigir. Ele está marcado em vermelho abaixo."
          : "Faltam " + problemas.length + " campos pra corrigir. Eles estão marcados em vermelho abaixo.";
        aviso.classList.add("mostra");
      }
      problemas[0].scrollIntoView({ behavior: "smooth", block: "center" });
      if (problemas[0].focus) problemas[0].focus({ preventScroll: true });
      return;
    }
    if (aviso) aviso.classList.remove("mostra");
    if (botao) { botao.disabled = true; botao.textContent = "Enviando..."; }
  });
})();
