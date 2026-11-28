import Foundation
import GameController

struct WalkGamepad: Encodable {
    let id: String
    let nintendo: Bool
    let axes: [Float]
    let interact: Bool
    let exit: Bool
    let fullscreen: Bool
    let run: Bool
    let dpadX: Float
    let dpadY: Float

    init?(_ controller: GCController) {
        guard let pad = controller.extendedGamepad else { return nil }
        id = String(ObjectIdentifier(controller).hashValue)
        let category = controller.productCategory.lowercased()
        nintendo = category.contains("switch") || category.contains("joycon")
        axes = [pad.leftThumbstick.xAxis.value, -pad.leftThumbstick.yAxis.value,
                pad.rightThumbstick.xAxis.value, -pad.rightThumbstick.yAxis.value]
        // GameController names the face buttons by label, including on Nintendo controllers.
        interact = pad.buttonA.isPressed
        exit = pad.buttonB.isPressed
        fullscreen = pad.buttonMenu.isPressed
        run = pad.rightTrigger.isPressed || pad.leftThumbstickButton?.isPressed == true
        dpadX = pad.dpad.xAxis.value
        dpadY = pad.dpad.yAxis.value
    }
}

// This helper is a background process. The renderer gates gameplay on window focus.
if #available(macOS 11.3, *) {
    GCController.shouldMonitorBackgroundEvents = true
}
FileHandle.standardInput.readabilityHandler = { handle in
    if handle.availableData.isEmpty { exit(0) }
}
let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
var lastSnapshot: Data?
let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { _ in
    let devices = GCController.controllers().compactMap(WalkGamepad.init).sorted { $0.id < $1.id }
    guard let snapshot = try? encoder.encode(devices), snapshot != lastSnapshot else { return }
    lastSnapshot = snapshot
    FileHandle.standardOutput.write(snapshot + Data([0x0a]))
}
RunLoop.main.add(timer, forMode: .common)
timer.fire()
RunLoop.main.run()
