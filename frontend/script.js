const menuGrid = document.querySelector("#menuGrid");
const categoryFilters = document.querySelector("#categoryFilters");
const menuSearch = document.querySelector("#menuSearch");
const menuCount = document.querySelector("#menuCount");
const openCartButton = document.querySelector("#openCart");
const closeCartButton = document.querySelector("#closeCart");
const cartDrawer = document.querySelector("#cartDrawer");
const drawerBackdrop = document.querySelector("#drawerBackdrop");
const cartLines = document.querySelector("#cartLines");
const cartCount = document.querySelector("#cartCount");
const drawerCount = document.querySelector("#drawerCount");
const cartSubtotal = document.querySelector("#cartSubtotal");
const checkoutButton = document.querySelector("#checkoutButton");
const toast = document.querySelector("#toast");

const money = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0
});

let menuItems = [];
let activeCategory = "Todos";
let searchTerm = "";
let cart = new Map();
let toastTimer;
let pendingOrder = null;

const orderDialog = document.querySelector("#orderDialog");
const orderNumber = document.querySelector("#orderNumber");
const orderSummary = document.querySelector("#orderSummary");
const orderTotal = document.querySelector("#orderTotal");
const confirmOrderButton = document.querySelector("#confirmOrder");
const cancelOrderButton = document.querySelector("#cancelOrder");
document.querySelector("#currentYear").textContent = new Date().getFullYear();

async function loadMenu() {
  try {
    const response = await fetch("./menu.json");
    if (!response.ok) throw new Error("No se pudo leer menu.json");
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("El menú debe ser una lista de productos");
    menuItems = data;
    renderFilters();
    renderMenu();
  } catch (error) {
    console.error(error);
    menuGrid.innerHTML = '<p class="empty-results">No se pudo cargar el menú. Abre este proyecto con Live Server para que el archivo JSON pueda leerse.</p>';
    menuCount.textContent = "";
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function renderFilters() {
  const categories = ["Todos", ...new Set(menuItems.map((item) => item.category))];
  categoryFilters.innerHTML = categories.map((category) => {
    const selected = category === activeCategory;
    return `<button class="filter-chip${selected ? " is-active" : ""}" type="button" data-category="${escapeHTML(category)}" aria-pressed="${selected}">${escapeHTML(category)}</button>`;
  }).join("");
}

function renderMenu() {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("es-MX");
  const visibleItems = menuItems.filter((item) => {
    const matchesCategory = activeCategory === "Todos" || item.category === activeCategory;
    const searchable = `${item.name} ${item.description} ${item.category}`.toLocaleLowerCase("es-MX");
    return matchesCategory && searchable.includes(normalizedSearch);
  });

  menuCount.textContent = `${visibleItems.length} ${visibleItems.length === 1 ? "opción" : "opciones"}`;
  if (visibleItems.length === 0) {
    menuGrid.innerHTML = '<p class="empty-results">No encontramos eso por aquí. Prueba con otra búsqueda. ☕</p>';
    return;
  }

  menuGrid.innerHTML = visibleItems.map((item) => `
    <article class="product-card">
      <div class="product-card__image">
        <img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.imageAlt)}" loading="lazy">
        ${item.badge ? `<span class="product-badge">${escapeHTML(item.badge)}</span>` : ""}
      </div>
      <div class="product-card__body">
        <div class="product-card__meta">
          <span class="product-category">${escapeHTML(item.category)}</span>
          <span class="product-rating" aria-label="Calificación ${escapeHTML(item.rating)} de 5">★ ${escapeHTML(item.rating)}</span>
        </div>
        <h3>${escapeHTML(item.name)}</h3>
        <p class="product-description">${escapeHTML(item.description)}</p>
        <div class="product-card__bottom">
          <span class="product-price">${money.format(item.price)}</span>
          <button class="add-button" type="button" data-add="${escapeHTML(item.id)}" aria-label="Agregar ${escapeHTML(item.name)} al pedido">Agregar <span aria-hidden="true">+</span></button>
        </div>
      </div>
    </article>
  `).join("");
}

function renderCart() {
  const entries = [...cart.entries()];
  const totalQuantity = entries.reduce((total, [, quantity]) => total + quantity, 0);
  const subtotal = entries.reduce((total, [id, quantity]) => {
    const item = menuItems.find((product) => product.id === id);
    return total + (item ? item.price * quantity : 0);
  }, 0);

  cartCount.textContent = totalQuantity;
  drawerCount.textContent = `(${totalQuantity})`;
  cartSubtotal.textContent = money.format(subtotal);
  openCartButton.setAttribute("aria-label", `Abrir carrito, ${totalQuantity} ${totalQuantity === 1 ? "producto" : "productos"}`);
  checkoutButton.disabled = totalQuantity === 0;

  if (entries.length === 0) {
    cartLines.innerHTML = '<p class="empty-cart">Tu carrito está vacío.<br><span>El café perfecto te está esperando.</span></p>';
    return;
  }

  cartLines.innerHTML = entries.map(([id, quantity]) => {
    const item = menuItems.find((product) => product.id === id);
    if (!item) return "";
    return `
      <article class="cart-line">
        <div class="cart-line__image"><img src="${escapeHTML(item.image)}" alt="" loading="lazy"></div>
        <div class="cart-line__info">
          <h3>${escapeHTML(item.name)}</h3>
          <p>${money.format(item.price)} c/u</p>
          <div class="quantity-controls" aria-label="Cantidad de ${escapeHTML(item.name)}">
            <button type="button" data-quantity="${escapeHTML(id)}" data-change="-1" aria-label="Quitar uno">−</button>
            <span>${quantity}</span>
            <button type="button" data-quantity="${escapeHTML(id)}" data-change="1" aria-label="Agregar uno">+</button>
          </div>
        </div>
        <span class="cart-line__price">${money.format(item.price * quantity)}</span>
      </article>
    `;
  }).join("");
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function setCartOpen(isOpen) {
  cartDrawer.classList.toggle("is-open", isOpen);
  cartDrawer.setAttribute("aria-hidden", String(!isOpen));
  drawerBackdrop.hidden = !isOpen;
  document.body.classList.toggle("drawer-open", isOpen);
  if (isOpen) {
    window.requestAnimationFrame(() => drawerBackdrop.classList.add("is-visible"));
    closeCartButton.focus();
  } else {
    drawerBackdrop.classList.remove("is-visible");
    openCartButton.focus();
  }
}

categoryFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  renderFilters();
  renderMenu();
});

menuSearch.addEventListener("input", () => {
  searchTerm = menuSearch.value;
  renderMenu();
});

menuGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const id = button.dataset.add;
  cart.set(id, (cart.get(id) || 0) + 1);
  renderCart();
  const item = menuItems.find((product) => product.id === id);
  if (item) showToast(`${item.name} se agregó a tu pedido.`);
});

cartLines.addEventListener("click", (event) => {
  const button = event.target.closest("[data-quantity]");
  if (!button) return;
  const id = button.dataset.quantity;
  const nextQuantity = (cart.get(id) || 0) + Number(button.dataset.change);
  if (nextQuantity <= 0) cart.delete(id);
  else cart.set(id, nextQuantity);
  renderCart();
});

openCartButton.addEventListener("click", () => setCartOpen(true));
closeCartButton.addEventListener("click", () => setCartOpen(false));
drawerBackdrop.addEventListener("click", () => setCartOpen(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cartDrawer.classList.contains("is-open")) setCartOpen(false);
});

// Mostrar datos de transferencia cuando se seleccionen
const transferDetails = document.getElementById("transferDetails");

document.querySelectorAll('input[name="paymentMethod"]').forEach(input => {
  input.addEventListener("change", () => {
    transferDetails.hidden = input.value !== "transferencia";
  });
});


checkoutButton.addEventListener("click", () => {
  if (cart.size === 0) return;

  const paymentMethod = document.querySelector(
    'input[name="paymentMethod"]:checked'
  )?.value;

  const deliveryMethod = document.querySelector(
    'input[name="deliveryMethod"]:checked'
  )?.value;

  const customerName = document.querySelector("#customerName").value.trim();
  const customerPhone = document.querySelector("#customerPhone").value.trim();
  const customerNotes = document.querySelector("#customerNotes").value.trim();

  if (!paymentMethod || !deliveryMethod) {
    showToast("Selecciona un método de pago y entrega.");
    return;
  }

  if (!customerName) {
    showToast("Escribe tu nombre completo.");
    return;
  }

  if (!/^\d{10}$/.test(customerPhone)) {
    showToast("Ingresa un teléfono válido de 10 dígitos.");
    return;
  }

  const productos = [...cart.entries()].map(([id, quantity]) => {
    const item = menuItems.find(product => product.id === id);

    return {
        id: id,
        nombre: item.name,
        precio: item.price,
        cantidad: quantity,
        importe: item.price * quantity
    };
});

  const total = productos.reduce((sum, product) => {
    return sum + product.importe;
  }, 0);

  pendingOrder = {
    cliente: {
      nombre: customerName,
      telefono: customerPhone,
      indicaciones: customerNotes
    },
    productos,
    metodoPago: paymentMethod,
    entrega: deliveryMethod,
    total
  };

  // Mostrar número de pedido
  orderNumber.textContent = "Pedido listo para confirmar";

  // Mostrar productos y cantidades
  orderSummary.innerHTML = pendingOrder.productos.map(product => `
    <div class="order-summary__item">
      <div>
        <strong>${escapeHTML(product.nombre)}</strong>
        <small>${product.cantidad} × ${money.format(product.precio)}</small>
      </div>
      <strong>${money.format(product.importe)}</strong>
    </div>
  `).join("");

  // Mostrar total
  orderTotal.textContent = money.format(pendingOrder.total);

  // Abrir ventana de confirmación
  orderDialog.showModal();
});


// Si el cliente cancela, conserva el carrito
cancelOrderButton.addEventListener("click", () => {
  orderDialog.close();
});

// Vaciar el carrito solamente después de confirmar

confirmOrderButton.addEventListener("click", async () => {

    if (!pendingOrder) return;

    confirmOrderButton.disabled = true;

    try {

        const datosPedido = {
            cliente: pendingOrder.cliente,
            metodoPago: pendingOrder.metodoPago,
            entrega: pendingOrder.entrega,

            productos: pendingOrder.productos.map(producto => ({
                id: producto.id,
                cantidad: producto.cantidad
            }))
        };

        const respuesta = await fetch(
            "../backend/registrar_pedido.php",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(datosPedido)
            }
        );

        const resultado = await respuesta.json();

        if (!respuesta.ok || !resultado.exito) {
            throw new Error(
                resultado.mensaje || "No se pudo registrar el pedido."
            );
        }

        const numero = "RT-" +
            String(resultado.id_pedido).padStart(6, "0");

        // Vaciar carrito después de guardar correctamente
        cart.clear();
        renderCart();

        pendingOrder = null;
        orderDialog.close();

        setCartOpen(false);

        showToast(`¡Pedido ${numero} registrado correctamente!`);

    } catch (error) {

        console.error("Error al registrar pedido:", error);

        showToast(
            error.message || "Ocurrió un error al registrar el pedido."
        );

    } finally {

        confirmOrderButton.disabled = false;

    }

});
//script para el formulario de datos del cliente
// ======================================
// RECORDAR DATOS DEL CLIENTE - ROJA TAZA
// ======================================

document.addEventListener("DOMContentLoaded", () => {

    const nameInput = document.getElementById("customerName");
    const phoneInput = document.getElementById("customerPhone");
    const notesInput = document.getElementById("customerNotes");
    const rememberCheckbox = document.getElementById("rememberCustomerData");

    const STORAGE_KEY = "rojaTazaCustomerData";

    // Recuperar información guardada
    const savedData = localStorage.getItem(STORAGE_KEY);

    if (savedData) {
        const customer = JSON.parse(savedData);

        nameInput.value = customer.name || "";
        phoneInput.value = customer.phone || "";
        notesInput.value = customer.notes || "";

        rememberCheckbox.checked = true;
    }

    // Guardar información
    function saveCustomerData() {

        if (rememberCheckbox.checked) {

            const customer = {
                name: nameInput.value.trim(),
                phone: phoneInput.value.trim(),
                notes: notesInput.value.trim()
            };

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(customer)
            );

        } else {

            localStorage.removeItem(STORAGE_KEY);

        }
    }

    // Actualizar información cuando el cliente escribe
    [nameInput, phoneInput, notesInput].forEach(input => {

        input.addEventListener("input", saveCustomerData);

    });

    // Activar o desactivar el almacenamiento
    rememberCheckbox.addEventListener("change", saveCustomerData);

});



loadMenu();
