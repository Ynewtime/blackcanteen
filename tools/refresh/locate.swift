import CoreGraphics
import CryptoKit
// Optional macOS triage for image-only tables. Never save Vision text or create rows.
import Foundation
import ImageIO
import Vision

enum ScanError: Error { case page, image }
func stopScan(_ message: String) -> Never {
  FileHandle.standardError.write(Data((message + "\n").utf8))
  exit(1)
}

let useNational = CommandLine.arguments.dropFirst().first == "--national"
let root = URL(fileURLWithPath: useNational ? "var/national" : "var/refresh", isDirectory: true)
let result = root.appendingPathComponent("ocr", isDirectory: true)

func imagePage(_ index: Int, pdf: CGPDFDocument) throws -> CGImage {
  guard let page = pdf.page(at: index) else { throw ScanError.page }
  let box = page.getBoxRect(.mediaBox)
  guard box.width > 0 && box.height > 0 && box.width < 5000 && box.height < 5000 else {
    throw ScanError.page
  }
  let size = 2260.0 / max(box.width, box.height)
  let turn = page.rotationAngle % 180 != 0
  let natural = CGRect(
    x: 0, y: 0, width: turn ? box.height : box.width, height: turn ? box.width : box.height)
  let rect = CGRect(
    x: 0, y: 0, width: ceil(natural.width * size), height: ceil(natural.height * size))
  guard
    let context = CGContext(
      data: nil, width: Int(rect.width), height: Int(rect.height),
      bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
  else { throw ScanError.image }
  context.setFillColor(CGColor(gray: 1.0, alpha: 1.0))
  context.fill(rect)
  context.scaleBy(x: size, y: size)
  context.concatenate(
    page.getDrawingTransform(.mediaBox, rect: natural, rotate: 0, preserveAspectRatio: true))
  context.drawPDFPage(page)
  guard let image = context.makeImage() else { throw ScanError.image }
  return image
}

func locate(_ index: Int, image: CGImage) throws -> [String: Int] {
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.minimumTextHeight = 0.005
  request.recognitionLanguages = ["zh-Hans", "en-US"]
  request.usesLanguageCorrection = false
  try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
  let words = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    .map { $0.filter { !$0.isWhitespace } }
  return [
    "page": index, "hits": words.filter { $0.contains("不合格") }.count,
    "other": words.filter { $0.contains("异议") || $0.contains("复检") || $0.contains("撤销") }.count,
    "recognizedBlocks": words.count,
  ]
}

func scan(_ sha: String) throws {
  guard sha.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else {
    throw ScanError.page
  }
  let file = root.appendingPathComponent("cache/" + sha)
  guard let data = try? Data(contentsOf: file, options: .mappedIfSafe),
    data.count <= 40 * 1024 * 1024,
    SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined() == sha
  else {
    throw ScanError.page
  }
  var rows: [[String: Int]] = []
  if data.starts(with: [37, 80, 68, 70]) {
    guard let provider = CGDataProvider(data: data as CFData), let pdf = CGPDFDocument(provider),
      !pdf.isEncrypted, pdf.numberOfPages > 0, pdf.numberOfPages <= 250
    else { throw ScanError.page }
    for i in 1...pdf.numberOfPages {
      let row = try autoreleasepool { try locate(i, image: imagePage(i, pdf: pdf)) }
      rows.append(row)
      if i % 20 == 0 { print("已读 \(i) / \(pdf.numberOfPages) 页") }
    }
  } else {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      CGImageSourceGetCount(source) == 1,
      let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = props[kCGImagePropertyPixelWidth] as? Int,
      let height = props[kCGImagePropertyPixelHeight] as? Int,
      (1...18000).contains(width), (1...18000).contains(height), width * height <= 50_000_000
    else { throw ScanError.image }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: 3000, kCGImageSourceCreateThumbnailWithTransform: true,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw ScanError.image
    }
    rows.append(try locate(1, image: image))
  }
  let instructions = "仅定位含不合格、异议、复检或撤销字样的页面。识别有遗漏，必须查看原表。"
  let output: [String: Any] = ["sha256": sha, "pages": rows, "warning": instructions]
  let url = result.appendingPathComponent(sha + ".json")
  try JSONSerialization.data(withJSONObject: output, options: [.prettyPrinted, .sortedKeys]).write(
    to: url, options: .atomic)
}

let args = CommandLine.arguments.dropFirst(useNational ? 2 : 1)
guard (1...128).contains(args.count) else { stopScan("请使用 npm run data:locate 指定报告目录或附件摘要。") }
try FileManager.default.createDirectory(at: result, withIntermediateDirectories: true)
var failed = 0
for (ordinal, sha) in args.enumerated() {
  do { try autoreleasepool { try scan(sha) } } catch {
    failed += 1
    print("第 \(ordinal+1) 份文件无法识别，需人工翻阅。")
  }
}
if failed > 0 { exit(1) }
