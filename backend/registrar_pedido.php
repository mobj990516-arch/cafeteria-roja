
<?php

require_once __DIR__ . '/conexion.php';

header('Content-Type: application/json; charset=utf-8');

function responder($codigo, $mensaje, $datos = []) {
    http_response_code($codigo);

    echo json_encode(
        array_merge([
            'exito' => $codigo >= 200 && $codigo < 300,
            'mensaje' => $mensaje
        ], $datos),
        JSON_UNESCAPED_UNICODE
    );

    exit;
}

// Solo aceptar solicitudes POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, 'Método no permitido.');
}

// Recibir información JSON
$datos = json_decode(file_get_contents('php://input'), true);

if (!is_array($datos)) {
    responder(400, 'Los datos enviados no son válidos.');
}

// Validar datos del cliente
$cliente = $datos['cliente'] ?? [];
$nombre = trim($cliente['nombre'] ?? '');
$telefono = trim($cliente['telefono'] ?? '');
$indicaciones = trim($cliente['indicaciones'] ?? '');

$metodoPago = trim($datos['metodoPago'] ?? '');
$entrega = trim($datos['entrega'] ?? '');
$productos = $datos['productos'] ?? [];

if (
    $nombre === '' ||
    strlen($nombre) > 100 ||
    !preg_match('/^\d{10}$/', $telefono) ||
    strlen($indicaciones) > 500 ||
    $metodoPago === '' ||
    strlen($metodoPago) > 30 ||
    $entrega === '' ||
    strlen($entrega) > 30
) {
    responder(400, 'Verifica los datos del cliente y del pedido.');
}

if (
    !is_array($productos) ||
    count($productos) < 1 ||
    count($productos) > 50
) {
    responder(400, 'El pedido no contiene productos válidos.');
}

// Leer catálogo original
$rutaMenu = __DIR__ . '/../frontend/menu.json';

if (!is_file($rutaMenu)) {
    responder(500, 'No se encontró el catálogo de productos.');
}

$menu = json_decode(
    file_get_contents($rutaMenu),
    true
);

if (!is_array($menu)) {
    responder(500, 'No se pudo leer el catálogo.');
}

// Crear catálogo indexado por ID
$catalogo = [];

foreach ($menu as $producto) {
    if (
        isset($producto['id'], $producto['name'], $producto['price']) &&
        is_numeric($producto['price']) &&
        $producto['price'] > 0
    ) {
        $catalogo[$producto['id']] = $producto;
    }
}

// Validar productos y calcular total
$detalles = [];
$total = 0;

foreach ($productos as $producto) {

    $id = $producto['id'] ?? '';
    $cantidad = filter_var(
        $producto['cantidad'] ?? null,
        FILTER_VALIDATE_INT
    );

    if (
        !is_string($id) ||
        !isset($catalogo[$id]) ||
        $cantidad === false ||
        $cantidad < 1 ||
        $cantidad > 50 ||
        isset($detalles[$id])
    ) {
        responder(400, 'Uno o más productos no son válidos.');
    }

    $item = $catalogo[$id];

    $precioCentavos = (int) round(
        (float) $item['price'] * 100
    );

    $subtotalCentavos = $precioCentavos * $cantidad;

    $detalles[$id] = [
        'id' => $id,
        'nombre' => $item['name'],
        'precio' => $precioCentavos / 100,
        'cantidad' => $cantidad,
        'subtotal' => $subtotalCentavos / 100
    ];

    $total += $subtotalCentavos;
}

try {

    $conexion->beginTransaction();

    // Registrar pedido principal
    $sqlPedido = "INSERT INTO pedidos
        (nombre_cliente, telefono, indicaciones,
         metodo_pago, metodo_entrega, total)
        VALUES (?, ?, ?, ?, ?, ?)";

    $stmtPedido = $conexion->prepare($sqlPedido);

    $stmtPedido->execute([
        $nombre,
        $telefono,
        $indicaciones,
        $metodoPago,
        $entrega,
        $total / 100
    ]);

    $idPedido = $conexion->lastInsertId();

    // Registrar productos del pedido
    $sqlDetalle = "INSERT INTO detalle_pedido
        (id_pedido, id_producto, nombre_producto,
         precio_unitario, cantidad, subtotal)
        VALUES (?, ?, ?, ?, ?, ?)";

    $stmtDetalle = $conexion->prepare($sqlDetalle);

    foreach ($detalles as $detalle) {

        $stmtDetalle->execute([
            $idPedido,
            $detalle['id'],
            $detalle['nombre'],
            $detalle['precio'],
            $detalle['cantidad'],
            $detalle['subtotal']
        ]);
    }

    // Confirmar transacción
    $conexion->commit();

    responder(201, 'Pedido registrado correctamente.', [
        'id_pedido' => $idPedido,
        'total' => $total / 100
    ]);

} catch (Throwable $e) {

    if ($conexion->inTransaction()) {
        $conexion->rollBack();
    }

    error_log($e->getMessage());

    responder(500, 'No se pudo registrar el pedido.');
}
