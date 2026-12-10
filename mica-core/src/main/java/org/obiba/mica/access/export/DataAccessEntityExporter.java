/*
 * Copyright (c) 2024 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.access.export;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.common.base.Splitter;
import com.google.common.base.Strings;
import com.google.common.collect.Maps;
import org.apache.commons.compress.utils.Lists;
import org.apache.poi.wp.usermodel.HeaderFooterType;
import org.apache.poi.xwpf.usermodel.*;
import org.json.JSONException;
import org.json.JSONObject;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Node;
import org.jsoup.nodes.TextNode;
import org.obiba.mica.access.domain.DataAccessEntity;
import org.obiba.mica.micaConfig.domain.AbstractDataAccessEntityForm;
import org.obiba.mica.micaConfig.service.helper.SchemaFormConfig;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTAbstractNum;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTLvl;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STNumberFormat;
import org.slf4j.Logger;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigInteger;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.slf4j.LoggerFactory.getLogger;

public class DataAccessEntityExporter {
  private static final Logger log = getLogger(DataAccessEntityExporter.class);

  private static final SimpleDateFormat ISO_8601 = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");

  private JsonNode schema;

  private JsonNode definition;

  private JsonNode model;

  private JSONObject wordConfig = new JSONObject();

  private String prefix = "";

  private Map<String, XWPFTable> tablesByPrefix = Maps.newHashMap();

  private DataAccessEntityExporter() {
  }

  public ByteArrayOutputStream export(String titleStr, String status, String id) throws IOException {
    try (XWPFDocument document = new XWPFDocument()) {
      // document title
      XWPFParagraph title = document.createParagraph();
      title.setAlignment(ParagraphAlignment.LEFT);
      title.setSpacingAfter(400);
      XWPFRun titleRun = title.createRun();
      titleRun.setText(String.format("%s [%s] - %s", titleStr, status, id));
      applyFontConfig(titleRun, getItemConfig("documentTitle"));

      // a JSON Forms UI schema (object) is walked as the definition tree of the angular-schema-form dialect (array)
      traverseDefinitionTree(document, definition.isObject() ? UischemaDefinition.toDefinition(definition, schema) : definition, model);

      // footer
      XWPFFooter footer = document.createFooter(HeaderFooterType.DEFAULT);
      XWPFParagraph footerParagraph = footer.createParagraph();
      XWPFRun footerRun = footerParagraph.createRun();
      footerRun.setText(String.format("%s [%s] - %s - %s", titleStr, status, id, ISO_8601.format(new Date())));
      applyFontConfig(footerRun, getItemConfig("footer"));

      ByteArrayOutputStream ba = new ByteArrayOutputStream();
      document.write(ba);
      return ba;
    }
  }

  /**
   * Traverse the definition items: object, array or text.
   *
   * @param document
   * @param node
   * @param modelObject
   */
  private void traverseDefinitionTree(XWPFDocument document, JsonNode node, JsonNode modelObject) {
    if (node.isObject()) {
      traverseObject(document, node, modelObject);
    } else if (node.isArray()) {
      for (JsonNode arrayElement : node) {
        // Recursively traverse array elements
        traverseDefinitionTree(document, arrayElement, modelObject);
      }
    } else if (node.isTextual()) {
      appendModelValue(document, node.asText(), node, modelObject);
    } else {
      log.warn("Unknown data access form definition node: {}", node);
    }
  }

  /**
   * Traverse a definition object.
   *
   * @param document
   * @param node
   * @param modelObject
   */
  private void traverseObject(XWPFDocument document, JsonNode node, JsonNode modelObject) {
    // hidden by a form rule: the form cleared its values
    // ponytail: a shown but unfilled conditional element is skipped too, evaluate the rules (angular-expressions) if it matters
    if (node.path("conditional").asBoolean() && !hasValue(node, modelObject)) return;
    if (node.has("key")) {
      String key = node.get("key").asText();
      JsonNode keySchema = getKeySchema(key);
      if (keySchema == null) {
        log.warn("Unknown data access form key: {}", key);
      } else if (keySchema.has("type") && "array".equals(keySchema.get("type").asText())) {
        appendModelValue(document, key, node, modelObject);
      } else if (node.has("items")) {
        traverseDefinitionTree(document, node.get("items"), modelObject);
      } else
        appendModelValue(document, node.get("key").asText(), node, modelObject);
    } else if (node.has("type")) {
      String type = node.get("type").asText();
      if ("help".equals(type)) {
        appendHelp(document, node);
      } else if ("tabs".equals(type)) {
        traverseDefinitionTree(document, node.get("tabs"), modelObject);
      } else if (node.has("items")) {
        traverseDefinitionTree(document, node.get("items"), modelObject);
      }
    } else if (node.has("items")) {
      appendHelp(document, node);
      traverseDefinitionTree(document, node.get("items"), modelObject);
    } else {
      log.warn("Unknown data access form definition node: {}", node);
    }
  }

  /** whether the item, or any keyed item of a section, has a value in the model */
  private boolean hasValue(JsonNode node, JsonNode modelObject) {
    if (node.isTextual() || node.has("key")) {
      JsonNode value = getModelValue(modelObject, node.isTextual() ? node.asText() : node.get("key").asText());
      return value != null && !value.isNull() && !(value.isContainerNode() && value.isEmpty()) && !(value.isTextual() && value.asText().isEmpty());
    }
    JsonNode items = node.has("tabs") ? node.get("tabs") : node.get("items");
    if (items == null) return false;
    for (JsonNode item : items) {
      if (hasValue(item, modelObject)) return true;
    }
    return false;
  }

  /**
   * Get the schema object for the provided key.
   *
   * @param key
   * @return
   */
  private JsonNode getKeySchema(String key) {
    if (key.contains("[]")) {
      List<String> keys = Splitter.on("[].").splitToList(key);
      List<JsonNode> nodes = Lists.newArrayList();
      for (String k : keys) {
        if (nodes.isEmpty()) {
          nodes.add(getNestedProperty(schema, k));
        } else {
          nodes.add(getNestedProperty(nodes.get(nodes.size() - 1).get("items"), k));
        }
      }
      return nodes.get(nodes.size() - 1);
    }
    return getNestedProperty(schema, key);
  }


  private JsonNode getNestedProperty(JsonNode base, String path) {
    JsonNode current = base;
    for (String part : path.split("\\.")) {
      if (current == null) return null;
      current = current.has("properties") ? current.get("properties").get(part) : current.get(part);
    }
    return current;
  }

  private JsonNode getModelValue(JsonNode base, String key) {
    if (key.contains("[]")) {
      return base.get(getKeyField(key));
    }
    if (!key.contains(".")) {
      return base.get(key);
    }
    JsonNode current = base;
    for (String part : key.split("\\.")) {
      if (current == null) return null;
      current = current.get(part);
    }
    return current;
  }

  /**
   * Get the field name for the provided key (last token in the case of a list).
   *
   * @param key
   * @return
   */
  private String getKeyField(String key) {
    if (key.contains("[]")) {
      List<String> keys = Splitter.on("[].").splitToList(key);
      return keys.get(keys.size() - 1);
    }
    if (key.contains(".")) {
      String[] parts = key.split("\\.");
      return parts[parts.length - 1];
    }
    return key;
  }


  /**
   * Append title and help texts without HTML formatting.
   *
   * @param document
   * @param item
   */
  private void appendHelp(XWPFDocument document, JsonNode item) {
    if (item.has("title")) {
      String htmlText = item.get("title").asText();
      parseAndRenderHTML(htmlText, document, "title");
    }
    if (item.has("helpvalue")) {
      String htmlText = item.get("helpvalue").asText();
      parseAndRenderHTML(htmlText, document, "help");
    }
  }

  private void parseAndRenderHTML(String html, XWPFDocument document, String itemKey) {
    for (Node node : Jsoup.parse(html).body().childNodes()) {
      if (node instanceof Element) {
        processElement((Element) node, document, itemKey);
      } else if (node instanceof TextNode && !((TextNode) node).isBlank()) {
        // a plain text (a group label, a help text without markup)
        XWPFParagraph paragraph = document.createParagraph();
        XWPFRun run = paragraph.createRun();
        run.setText(((TextNode) node).text().trim());
        applyFontConfig(run, getItemConfig(itemKey));
        paragraph.setSpacingAfter(100);
      }
    }
  }

  private XWPFParagraph processElement(Element element, XWPFDocument document, String itemKey) {
    if ("ul".equals(element.tagName()) || "ol".equals(element.tagName())) {
      XWPFParagraph paragraph = null;
      for (Element listItem : element.children()) {
        paragraph = processElement(listItem, document, itemKey); // Process each <li> item in <ul>
      }
      if (paragraph != null) paragraph.setSpacingAfter(100);
      return paragraph;
    }

    XWPFParagraph paragraph = document.createParagraph();
    XWPFRun run = paragraph.createRun();
    applyFontConfig(run, getItemConfig(itemKey)); // apply default

    switch (element.tagName()) {
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6":
        run.setText(element.text());
        applyFontConfig(run, getItemConfig(element.tagName()));
        paragraph.setSpacingAfter(200);
        break;
      case "p":
      case "div":
        run.setText(element.text());
        paragraph.setSpacingAfter(100);
        break;
      case "b":
        run.setBold(true);
        run.setText(element.text());
        break;
      case "i":
        run.setItalic(true);
        run.setText(element.text());
        break;
      case "u":
        run.setUnderline(UnderlinePatterns.SINGLE);
        run.setText(element.text());
        break;
      case "li":
        run.setText("• " + element.text()); // Add bullet symbol manually
        paragraph.setIndentationLeft(300); // Set indentation for list items
        paragraph.setSpacingAfter(50); // Space between list items
        break;
      default:
        run.setText(element.text());  // For other tags, just set plain text
        paragraph.setSpacingAfter(100);
        break;
    }
    return paragraph;
  }

  /**
   * Append model value as text, recursively if the value is an array.
   *
   * @param document
   * @param key
   * @param keyDescription
   * @param modelObject
   */
  private void appendModelValue(XWPFDocument document, String key, JsonNode keyDescription, JsonNode modelObject) {
    JsonNode keySchema = getKeySchema(key);
    if (keySchema == null) return;

    JsonNode value = getModelValue(modelObject, key);

    if (value == null) {
      if (getEmptyValueConfig().getBoolean("visible")) {
        if (tablesByPrefix.containsKey(prefix)) {
          XWPFTableRow row = tablesByPrefix.get(prefix).createRow();
          appendKeyTitle(row, key);
          appendEmptyValue(row);
        } else {
          appendKeyTitle(document, key);
          appendEmptyValue(document);
        }
      }
    } else if (keySchema.has("type")) {
      XWPFTableRow row = null;
      if (tablesByPrefix.containsKey(prefix)) {
        row = tablesByPrefix.get(prefix).createRow();
        appendKeyTitle(row, key);
      } else {
        appendKeyTitle(document, key);
      }
      String type = keySchema.get("type").asText();
      if ("array".equals(type)) {
        if (keySchema.has("title")) {
          addLineBreak(document);
        }
        JsonNode items = keySchema.get("items");
        if (items.has("enum") || items.has("oneOf")) {
          addEnumValues(document, keyDescription, items, value);
          addLineBreak(document);
        } else if (items.has("type") && "string".equals(items.get("type").asText())) {
          for (JsonNode itemValue : value) {
            addBulletedListItem(document, itemValue.asText());
          }
          addLineBreak(document);
        } else {
          List<JsonNode> itemsDescriptions = getItems(keyDescription);
          int count = 1;
          String savedPrefix = prefix;
          for (JsonNode itemValue : value) {
            prefix = Strings.isNullOrEmpty(savedPrefix) ? "" + count : String.format("%s.%s", savedPrefix, count);

            if (isArrayAsTable()) {
              if (count > 1) addLineBreak(document);
              XWPFTable table = document.createTable();
              table.setWidth("100%");
              table.setInsideHBorder(XWPFTable.XWPFBorderType.SINGLE, 2, 0, "757575");
              table.setInsideVBorder(XWPFTable.XWPFBorderType.SINGLE, 2, 0, "757575");
              table.setTopBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "757575");
              table.setBottomBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "757575");
              table.setLeftBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "757575");
              table.setRightBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "757575");
              tablesByPrefix.put(prefix, table);
              appendTitle(table.getRow(0).getCell(0), String.format("[%s]", prefix));
            } else {
              appendTitle(document, String.format("[%s]", prefix));
            }

            for (JsonNode itemDescription : itemsDescriptions) {
              String itemKey = itemDescription.isTextual() ? itemDescription.asText() : itemDescription.get("key").asText();
              appendModelValue(document, itemKey, itemDescription, itemValue);
            }
            count++;
          }
          prefix = savedPrefix;
          addLineBreak(document);
        }
      } else if ("object".equals(type)) {
        if (keySchema.has("format") && "obibaFiles".equals(keySchema.get("format").asText())) {
          if (row == null) {
            appendModelValueAsFiles(document, value);
          } else {
            appendModelValueAsFiles(document, row, value);
          }
        }
      } else if (row == null) {
        appendModelValueAsText(document, keyDescription, keySchema, value);
      } else {
        appendModelValueAsText(row, keyDescription, keySchema, value);
      }
    } else {
      appendKeyTitle(document, key);
      appendModelValueAsText(document, keyDescription, keySchema, value);
    }
  }

  /**
   * Add enum values from an array as bulleted list items, using the titleMap definition (angular-schema-form)
   * or the oneOf titles of the items schema (JSON Forms) if any.
   *
   * @param document The document to append to
   * @param keyDescription The key description containing titleMap
   * @param itemsSchema The schema of the array items, containing oneOf
   * @param value The array of enum values to process
   */
  private void addEnumValues(XWPFDocument document, JsonNode keyDescription, JsonNode itemsSchema, JsonNode value) {
    for (JsonNode itemValue : value) {
      String txtValue;
      if (itemValue.isContainerNode()) {
        // Need to convert to string for containers
        txtValue = itemValue.toString();
      } else {
        txtValue = itemValue.asText();
      }
      addBulletedListItem(document, labelOf(keyDescription, itemsSchema, itemValue, txtValue));
    }
  }

  /**
   * The label of a value: from the titleMap of the key description (angular-schema-form), else from the
   * oneOf of the schema (JSON Forms, {@code { const, title }}), else the value itself.
   */
  private String labelOf(JsonNode keyDescription, JsonNode keySchema, JsonNode value, String txtValue) {
    JsonNode titleMap = keyDescription == null ? null : keyDescription.get("titleMap");
    if (titleMap != null && titleMap.isArray()) {
      for (JsonNode map : titleMap) {
        if (map.has("value") && map.has("name")) {
          JsonNode mapValue = map.get("value");
          if (mapValue != null && (mapValue.equals(value) || mapValue.toString().equals(value.toString()) || mapValue.asText().equals(txtValue))) {
            return map.get("name").asText();
          }
        }
      }
    }
    JsonNode oneOf = keySchema == null ? null : keySchema.get("oneOf");
    if (oneOf != null && oneOf.isArray()) {
      for (JsonNode option : oneOf) {
        if (option.has("const") && option.has("title")) {
          JsonNode constValue = option.get("const");
          if (constValue.equals(value) || constValue.asText().equals(txtValue)) {
            return option.get("title").asText();
          }
        }
      }
    }
    return txtValue;
  }


  /**
   * Get the real list of child items, skipping the intermediate sections.
   *
   * @param node
   * @return
   */
  private List<JsonNode> getItems(JsonNode node) {
    List<JsonNode> items = Lists.newArrayList();
    if (node.has("items")) {
      for (JsonNode item : node.get("items")) {
        if (item.isTextual() || item.has("key")) {
          items.add(item);
        } else if (item.has("items")) {
          // a section or a titled group of the item definition
          items.addAll(getItems(item));
        }
        // a help block has no value
      }
    }
    return items;
  }

  /**
   * Append the file names from obibaFile objects.
   *
   * @param document
   * @param value
   */
  private void appendModelValueAsFiles(XWPFDocument document, JsonNode value) {
    if (!value.has("obibaFiles")) return;
    JsonNode files = value.get("obibaFiles");
    if (!files.isArray()) return;
    for (JsonNode file : files) {
      addBulletedListItem(document, file.get("fileName").asText());
    }
    addLineBreak(document);
  }

  private void appendModelValueAsFiles(XWPFDocument document, XWPFTableRow row, JsonNode value) {
    if (!value.has("obibaFiles")) return;
    JsonNode files = value.get("obibaFiles");
    if (!files.isArray()) return;
    for (JsonNode file : files) {
      addBulletedListItem(document, row, file.get("fileName").asText());
    }
  }

  private void appendEmptyValue(XWPFDocument document) {
    XWPFParagraph paragraph = createParagraph(document);
    appendEmptyValue(paragraph, true);
  }

  private void appendEmptyValue(XWPFTableRow row) {
    XWPFParagraph paragraph = row.addNewTableCell().getParagraphs().get(0);
    appendEmptyValue(paragraph, false);
  }

  /**
   * Append a text informing that there is a missing value.
   *
   * @param paragraph
   */
  private void appendEmptyValue(XWPFParagraph paragraph, boolean lineBreak) {
    JSONObject emptyValueConfig = getEmptyValueConfig();
    String nullText = emptyValueConfig.getString("nullText");
    paragraph.setAlignment(ParagraphAlignment.LEFT);
    XWPFRun valueRun = paragraph.createRun();
    valueRun.setText(nullText);
    applyFontConfig(valueRun, getEmptyValueConfig());
    if (lineBreak) valueRun.addBreak();
  }

  private void appendTitle(XWPFDocument document, String title) {
    XWPFParagraph paragraph = createParagraph(document);
    appendTitle(paragraph, title);
  }

  private void appendTitle(XWPFTableCell cell, String title) {
    XWPFParagraph paragraph = cell.getParagraphs().get(0);
    appendTitle(paragraph, title);
  }

  /**
   * Append text as a field title.
   *
   * @param paragraph
   * @param title
   */
  private void appendTitle(XWPFParagraph paragraph, String title) {
    paragraph.setAlignment(ParagraphAlignment.LEFT);
    XWPFRun keyRun = paragraph.createRun();
    keyRun.setText(title);
    applyFontConfig(keyRun, getItemConfig("field"));
  }

  /**
   * Apply the font configuration.
   *
   * @param run
   * @param itemConfig
   */
  private void applyFontConfig(XWPFRun run, JSONObject itemConfig) {
    if (itemConfig != null && itemConfig.has("style")) {
      // FIXME does not seem to work, provided style is not applied
      run.setStyle(getStyleConfig(itemConfig));
    } else {
      JSONObject fontConfig = getFontConfig(itemConfig != null && itemConfig.has("font") ? itemConfig : wordConfig);
      run.setFontFamily(fontConfig.getString("family"));
      run.setFontSize(fontConfig.getInt("size"));
      run.setItalic(fontConfig.getBoolean("italic"));
      run.setBold(fontConfig.getBoolean("bold"));
      run.setColor(fontConfig.getString("color"));
    }
  }

  /**
   * Get the schema object from provided key and append its title if any.
   *
   * @param document
   * @param key
   */
  private void appendKeyTitle(XWPFDocument document, String key) {
    JsonNode keySchema = getKeySchema(key);
    if (keySchema == null || !keySchema.has("title")) return;
    String title = keySchema.get("title").asText();
    appendTitle(document, title);
  }

  private void appendKeyTitle(XWPFTableRow row, String key) {
    JsonNode keySchema = getKeySchema(key);
    if (keySchema == null || !keySchema.has("title")) return;
    String title = keySchema.get("title").asText();
    XWPFParagraph paragraph = row.getCell(0).getParagraphs().get(0);
    XWPFRun keyRun = paragraph.createRun();
    keyRun.setText(title);
    applyFontConfig(keyRun, getItemConfig("field"));
  }

  private void appendModelValueAsText(XWPFTableRow row, JsonNode keyDescription, JsonNode keySchema, JsonNode value) {
    XWPFParagraph valueParagraph = row.addNewTableCell().getParagraphs().get(0);
    appendModelValueAsText(valueParagraph, keyDescription, keySchema, value, false);
  }

  private void appendModelValueAsText(XWPFDocument document, JsonNode keyDescription, JsonNode keySchema, JsonNode value) {
    XWPFParagraph valueParagraph = createParagraph(document);
    appendModelValueAsText(valueParagraph, keyDescription, keySchema, value, true);
  }

  /**
   * Append model value, use titleMap definition or oneOf schema titles if any.
   *
   * @param valueParagraph
   * @param keyDescription
   * @param keySchema
   * @param value
   */
  private void appendModelValueAsText(XWPFParagraph valueParagraph, JsonNode keyDescription, JsonNode keySchema, JsonNode value, boolean lineBreak) {
    valueParagraph.setAlignment(ParagraphAlignment.LEFT);
    String txtValue = labelOf(keyDescription, keySchema, value, value.asText());
    addTextWithLineBreak(valueParagraph, txtValue, getItemConfig("value"), lineBreak);
  }

  /**
   * Append text with a specified font configuration and optionally include its line break.
   *
   * @param paragraph
   * @param text
   * @param itemConfig
   * @param lineBreak
   */
  private void addTextWithLineBreak(XWPFParagraph paragraph, String text, JSONObject itemConfig, boolean lineBreak) {
    Splitter.on("\n").split(text).forEach(str -> {
      XWPFRun run = paragraph.createRun();
      run.setText(str);
      applyFontConfig(run, itemConfig);
      if (lineBreak) run.addBreak();
    });
  }

  /**
   * Add a bulleted list item.
   *
   * @param document
   * @param listItem
   */
  private void addBulletedListItem(XWPFDocument document, String listItem) {
    XWPFParagraph paragraph = createParagraph(document);
    paragraph.setNumID(addBulletNumbering(document));
    XWPFRun run = paragraph.createRun();
    run.setText(listItem);
    applyFontConfig(run, getItemConfig("value"));
  }

  private void addBulletedListItem(XWPFDocument document, XWPFTableRow row, String listItem) {
    XWPFParagraph paragraph = row.addNewTableCell().getParagraphs().get(0);
    paragraph.setNumID(addBulletNumbering(document));
    XWPFRun run = paragraph.createRun();
    run.setText(listItem);
    applyFontConfig(run, getItemConfig("value"));
  }

  /**
   * Register bullet number in document.
   *
   * @param document
   * @return
   */
  private BigInteger addBulletNumbering(XWPFDocument document) {
    // Create a numbering instance and set the bullet style
    CTAbstractNum cTAbstractNum = CTAbstractNum.Factory.newInstance();
    cTAbstractNum.setAbstractNumId(BigInteger.valueOf(0));
    CTLvl cTLvl = cTAbstractNum.addNewLvl();
    cTLvl.setIlvl(BigInteger.valueOf(0));
    cTLvl.addNewNumFmt().setVal(STNumberFormat.BULLET);
    cTLvl.addNewLvlText().setVal("•");
    XWPFAbstractNum abstractNum = new XWPFAbstractNum(cTAbstractNum);
    BigInteger oldAbstractNum = document.createNumbering().addAbstractNum(abstractNum);

    // Create a numbering level reference
    return document.getNumbering().addNum(oldAbstractNum);
  }

  /**
   * Add a line break to the document.
   *
   * @param document
   */
  private void addLineBreak(XWPFDocument document) {
    createParagraph(document);
  }

  /**
   * Use the prefix string to count the number of indentations to apply.
   *
   * @return
   */
  private int getIndentation() {
    return Strings.isNullOrEmpty(prefix) ? 0 : prefix.split("\\.").length;
  }

  /**
   * Create a paragraph and apply indentations if any.
   *
   * @param document
   * @return
   */
  private XWPFParagraph createParagraph(XWPFDocument document) {
    XWPFParagraph paragraph = document.createParagraph();
    if (!isArrayAsTable()) paragraph.setIndentationLeft(getIndentation() * 360);
    return paragraph;
  }

  private boolean isArrayAsTable() {
    try {
      return "table".equals(wordConfig.getJSONObject("array").getString("layout"));
    } catch (JSONException e) {
      return true;
    }
  }

  private JSONObject getEmptyValueConfig() {
    try {
      return wordConfig.getJSONObject("emptyValue");
    } catch (JSONException e) {
      return new JSONObject("{" +
        "  \"visible\": false," +
        "  \"nullText\": \"N/A\"" +
        "}");
    }
  }

  private JSONObject getItemConfig(String key) {
    try {
      return wordConfig.getJSONObject(key);
    } catch (JSONException e) {
      return new JSONObject("{}");
    }
  }

  private String getStyleConfig(JSONObject config) {
    return config.has("style") ? config.getString("style") : "";
  }

  private JSONObject getFontConfig(JSONObject config) {
    try {
      return config.getJSONObject("font");
    } catch (JSONException e) {
      return new JSONObject("{\n" +
        "  \"family\": \"Arial\",\n" +
        "  \"size\": 10,\n" +
        "  \"italic\": false,\n" +
        "  \"bold\": false,\n" +
        "  \"color\": \"000000\"\n" +
        "}");
    }
  }

  public static Builder newBuilder() {
    return new Builder();
  }

  public static class Builder {

    private final DataAccessEntityExporter exporter;

    private ObjectMapper objectMapper = new ObjectMapper();

    public Builder() {
      exporter = new DataAccessEntityExporter();
    }

    public Builder config(SchemaFormConfig config, JSONObject wordConfig) {
      schema(config.getSchema());
      definition(config.getDefinition());
      model(config.getModel());
      return wordConfig(wordConfig);
    }

    /** the fonts and layout of the document, see the {@code export-word.json} of the form */
    public Builder wordConfig(JSONObject wordConfig) {
      this.exporter.wordConfig = wordConfig;
      return this;
    }

    public Builder form(AbstractDataAccessEntityForm form) {
      schema(form.getSchema());
      definition(form.getDefinition());
      return this;
    }

    public Builder entity(DataAccessEntity entity) {
      model(entity.getContent());
      return this;
    }

    public Builder schema(String schema) {
      try {
        this.exporter.schema = objectMapper.readTree(schema);
      } catch (JsonProcessingException e) {
        throw new RuntimeException(e);
      }
      return this;
    }

    public Builder definition(String definition) {
      try {
        this.exporter.definition = objectMapper.readTree(definition);
      } catch (JsonProcessingException e) {
        throw new RuntimeException(e);
      }
      return this;
    }

    public Builder model(String model) {
      try {
        this.exporter.model = objectMapper.readTree(Strings.isNullOrEmpty(model) ? "{}" : model);
      } catch (JsonProcessingException e) {
        throw new RuntimeException(e);
      }
      return this;
    }

    public DataAccessEntityExporter build() {
      return exporter;
    }

  }

}
