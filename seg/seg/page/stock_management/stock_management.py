# Copyright (c) 2017-2026, libracore AG and Contributors
# License: GNU General Public License v3. See license.txt

import frappe
from frappe.utils import cint, flt, sbool, getdate
from erpnext.buying.doctype.purchase_order.purchase_order import make_purchase_receipt
from erpnext.setup.utils import get_exchange_rate
import json
from erpnext.selling.doctype.sales_order.sales_order import make_delivery_note
from erpnext.stock.get_item_details import get_item_details

@frappe.whitelist()
def get_entry_warehouse_items():
    #Get Entry Warehouse
    entry_warehouse = get_entry_warehouse()
    
    #Get all Items in Entry Warehouse
    items = frappe.get_all("Bin", filters={'warehouse': entry_warehouse,  'actual_qty': [">", 0]}, fields=["item_code", "actual_qty"])
    #Prepare response
    if len(items) > 0:
        response = []
        for item in items:
            #Get Item Doc
            item_doc = frappe.get_doc("Item", item.get('item_code'))
            
            #Add Information for this item to response
            item_response = {
                        'item_code': item.get('item_code'),
                        'picture': item_doc.get('image') or "",
                        'content': {
                            'qty': item.get('actual_qty'),
                            'item_name': item_doc.get('item_name'),
                            'locations': get_item_locations(item.get('item_code')),
                            'stored_qty': 0
                        }}
        
            response.append(item_response)
    else:
        response = None
    
    return response

def get_item_locations(item_code):
    #Get all Item Locations
    warehouses = frappe.get_all("Bin", filters={"item_code": item_code}, fields=["warehouse", "actual_qty"])
    
    #Return Information String
    #Only warehouses with actual stock are listed (intentional filter);
    #NULL actual_qty must not crash the comparison, and the separator is
    #tracked by the first *listed* entry, not the row index
    if len(warehouses) > 0:
        wh_info = ""
        has_entries = False
        for wh in warehouses:
            if (wh.get('actual_qty') or 0) > 0:
                entry = "{0}({1})".format(wh.get('warehouse'), cint(wh.get('actual_qty')))
                wh_info += entry if not has_entries else ", " + entry
                has_entries = True
    else:
        wh_info = None
    
    return wh_info

@frappe.whitelist()
def get_single_item_information(item):
    #Get Entry Warehouse
    entry_warehouse = get_entry_warehouse()
    
    item_information = frappe.db.sql("""
                                    SELECT
                                        `tabItem`.`item_code` AS `item_code`,
                                        `tabItem`.`item_name` AS `item_name`,
                                        `tabItem`.`image` AS `image`,
                                        `tabBin`.`actual_qty` AS `qty_on_entry_wh`
                                    FROM
                                        `tabItem`
                                    LEFT JOIN
                                        `tabBin` ON `tabItem`.`item_code` = `tabBin`.`item_code`
                                    WHERE
                                        `tabItem`.`item_code` = %(item)s
                                    AND
                                        `tabBin`.`warehouse` = %(warehouse)s;""", {'item': item, 'warehouse': entry_warehouse}, as_dict=True)
    if len(item_information) > 0:
        response = [{
                    'item_code': item_information[0].get('item_code'),
                    'picture': item_information[0].get('image') or "",
                    'content': {
                        'qty_on_entry_wh': item_information[0].get('qty_on_entry_wh'),
                        'item_name': item_information[0].get('item_name'),
                        'locations': get_item_locations(item_information[0].get('item_code'))
                    }}]
        return response
    return None

@frappe.whitelist()
def get_entry_warehouse():
    entry_warehouse = frappe.db.get_single_value("SEG Settings", "entry_warehouse")
    return entry_warehouse

@frappe.whitelist()
def get_warehouse_overview(item):
    #Get all Warehouses for specific Item
    item_warehouses = get_item_warehouse(item)
    
    #Get all Free Warehouses
    free_warehouses = get_free_warehouse()
    
    #return dict with all warehouses
    warehouse_dict = {'item_warehouses': item_warehouses, 'free_warehouses': free_warehouses}
    return warehouse_dict
    
def get_item_warehouse(item):
    warehouses = frappe.db.sql("""
                                SELECT
                                    `tabBin`.`item_code` AS `item_code`,
                                    `tabBin`.`warehouse` AS `warehouse`,
                                    `tabBin`.`actual_qty` AS `qty`,
                                    `tabWarehouse`.`warehouse_type` AS `warehouse_type`,
                                    `tabWarehouse`.`warehouse_size` AS `warehouse_size`
                                FROM
                                    `tabBin`
                                LEFT JOIN
                                    `tabWarehouse` ON `tabWarehouse`.`name` = `tabBin`.`warehouse`
                                WHERE
                                    `item_code` = %(item)s
                                AND
                                    `actual_qty` > 0;""", {'item': item}, as_dict=True)
    
    return warehouses

def get_free_warehouse():
    warehouses = frappe.db.sql("""
                                SELECT
                                    `tabWarehouse`.`name` AS `warehouse`,
                                    `tabWarehouse`.`warehouse_type` AS `warehouse_type`,
                                    IFNULL(
                                        (
                                            SELECT SUM(`actual_qty`)
                                            FROM `tabBin`
                                            WHERE `tabBin`.`warehouse` = `tabWarehouse`.`name`
                                        ),
                                        0
                                    ) AS `total`,
                                    `tabWarehouse`.`warehouse_size` AS `warehouse_size`
                                FROM
                                    `tabWarehouse`
                                WHERE
                                    `disabled` = 0
                                ORDER BY
                                    CASE `warehouse_type`
                                        WHEN 'BP' THEN 1
                                        WHEN 'LP' THEN 2
                                        WHEN 'KP' THEN 3
                                        ELSE 4
                                    END;
                            """, as_dict=True)
    empty_wh = []
    if len(warehouses) > 0:
        for wh in warehouses:
            if not wh.get('total') or wh.get('total') < 1:
                empty_wh.append(wh)
    
    return empty_wh

@frappe.whitelist()
def get_filter_warehouses(item, check_alternative=False):
    if check_alternative:
        item_alternative = check_item_alternative(item)
        if item_alternative:
            item = item_alternative.get('item_code')
    warehouses = get_item_warehouse(item)
    warehouse_list = [row.warehouse for row in warehouses]
    return warehouse_list

#Create Stock Entries from "Eingangslager"
@frappe.whitelist()
def create_enter_stock_entry(item, target_warehouse, qty):
    #Check Parameter
    if not frappe.db.exists("Item", item):
        return {'success': False, 'error': "Artikel existiert nicht."}
    
    if not frappe.db.exists("Warehouse", target_warehouse):
        return {'success': False, 'error': "Lagerplatz existiert nicht."}
    
    #Get Sorce Warehouse (Eingangslager)
    source_warehouse = get_entry_warehouse()
    
    stock_entry = create_single_stock_entry("Material Transfer", item, qty, source_warehouse, target_warehouse)
    
    return {'success': True, 'error': None}
    
def create_single_stock_entry(entry_type, item, qty, source_warehouse=None, target_warehouse=None):
    stock_entry = frappe.new_doc("Stock Entry")

    stock_entry.stock_entry_type = entry_type

    stock_entry.append("items", {
        'item_code': item,
        'qty': qty,
        's_warehouse': source_warehouse,
        't_warehouse': target_warehouse
    })
    
    try:
        stock_entry.insert()
        stock_entry.submit()
        return stock_entry.name
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0}".format(Err))
        frappe.throw("Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt.")

#Get Open Orders for Purchase Receipt
@frappe.whitelist()
def get_open_orders(supplier, order):
    #Prepare condition
    supplier_condition = """"""
    if supplier:
        supplier_condition = """AND `tabPurchase Order`.`supplier` = '{0}'""".format(supplier)
    
    order_condition = """"""
    if order:
        order_condition = """AND `tabPurchase Order`.`name` = '{0}'""".format(order)
    
    #Get orders
    open_orders = frappe.db.sql("""
                                SELECT
                                    `tabPurchase Order`.`name`,
                                    DATE_FORMAT(`tabPurchase Order`.`transaction_date`, '%d.%m.%Y') AS `transaction_date`,
                                    DATE_FORMAT(`tabPurchase Order`.`schedule_date`, '%d.%m.%Y') AS `formatted_schedule_date`,
                                    `tabPurchase Order`.`supplier`,
                                    COUNT(
                                        CASE
                                            WHEN `tabPurchase Order Item`.`received_qty`
                                                 < `tabPurchase Order Item`.`qty`
                                            THEN 1
                                        END
                                    ) AS `open_items`
                                FROM
                                    `tabPurchase Order`
                                LEFT JOIN
                                    `tabPurchase Order Item` ON `tabPurchase Order Item`.`parent` = `tabPurchase Order`.`name`
                                WHERE
                                    `tabPurchase Order`.`per_received` < 100
                                AND
                                    `tabPurchase Order`.`docstatus` = 1
                                AND
                                    `tabPurchase Order`.`status` != 'Closed'
                                {supplier_condition}
                                {order_condition}
                                GROUP BY
                                    `tabPurchase Order`.`name`
                                ORDER BY
                                    `tabPurchase Order`.`schedule_date` ASC;""".format(supplier_condition=supplier_condition, order_condition=order_condition), as_dict=True)
    
    return open_orders

#Get Items from Open Order
@frappe.whitelist()
def get_order_items(order, item=False):
    item_condition = """"""
    if item:
        item_condition = """AND `tabPurchase Order Item`.`item_code` = '{0}'""".format(item)

    items = frappe.db.sql("""
                            SELECT
                                `tabPurchase Order Item`.`item_code` AS `item_code`,
                                `tabPurchase Order Item`.`item_name` AS `item_name`,
                                (`tabPurchase Order Item`.`qty` - `tabPurchase Order Item`.`received_qty`) AS `qty`,
                                `tabItem`.`image` AS `image`
                            FROM
                                `tabPurchase Order Item`
                            LEFT JOIN
                                `tabItem` ON `tabItem`.`name` = `tabPurchase Order Item`.`item_code`
                            WHERE
                                `tabPurchase Order Item`.`parent` = %(po)s
                            {item_condition};""".format(item_condition=item_condition), {'po': order}, as_dict=True)
    
    #Prepare response
    if len(items) > 0:
        response = []
        for item in items:
            #Add Information for this item to response
            if item.get('qty') > 0:
                item_response = {
                            'item_code': item.get('item_code'),
                            'picture': item.get('image') or "",
                            'content': {
                                'qty': item.get('qty'),
                                'item_name': item.get('item_name'),
                                'locations': get_item_locations(item.get('item_code')),
                                'stored_qty': 0
                            }}
                response.append(item_response)
    else:
        response = None
    return response

@frappe.whitelist()
def store_everything(order, submit):
    #get entry warehouse
    entry_warehouse = get_entry_warehouse()
    #create purchase receipt
    purchase_receipt = make_purchase_receipt(order)
    #update items with seg price values
    updated_items = get_updated_seg_prices(purchase_receipt.get('items'), purchase_receipt.get('buying_price_list'), purchase_receipt.get('currency'))
    purchase_receipt.set("items", updated_items)
    #set entry warehouse
    for item in purchase_receipt.items:
        item.warehouse = entry_warehouse
    #insert receipt
    try:
        purchase_receipt.insert()
        #Directly Submit with standard Freight Costs
        if sbool(submit):
            #Update SEG Totals and add Freight Costs/Exchange Fees
            purchase_receipt = calcualte_seg_totals(purchase_receipt)
            purchase_receipt.submit()
            return {'success': True, 'error': None, 'message': "Wareneingang {0} wurde erfolgreich gebucht.".format(purchase_receipt.name) }
        return {'success': True, 'error': None, 'message': "Wareneingang {0} wurde erfolgreich erstellt.".format(purchase_receipt.name) }
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0}".format(Err))
        frappe.throw("Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt.")


def get_updated_seg_prices(items, price_list, currency):
    if currency != "CHF":
        exchange_rate = get_exchange_rate(currency, "CHF")
    for item in items:
        item_price = frappe.get_all(
            "Item Price",
            filters={
                        'item_code': item.get('item_code'),
                        'price_list': price_list,
                        'supplier': ""},
            fields=["name"]
            )

        
        if len(item_price) > 0:
            item_price_doc = frappe.get_doc("Item Price", item_price[0])
            item.freight_costs = item_price_doc.get('freight_costs') or 0
            item.currency_exchange_fees = item_price_doc.get('currency_exchange_fee') or 0
            if currency != "CHF":
                price_with_fee = item.get('rate') + (item.get('rate') / 100 * item_price_doc.get('currency_exchange_fee') or 0)
                price_in_chf = price_with_fee * exchange_rate
            else:
                price_in_chf = item.get('rate')
            seg_purchase_price = price_in_chf + item_price_doc.get('freight_costs') or 0
            item.seg_purchase_price = seg_purchase_price
            item.seg_amount = seg_purchase_price * item.qty
    return items

#Translate Barcode to Item Code
@frappe.whitelist()
def get_item_code(barcode):
    item = frappe.get_all("Item Barcode", filters={'barcode': barcode,'barcode_type': "EAN"}, fields=["parent"])
    if len(item) > 0:
        item_dict = get_single_item_basic_information(item[0].parent)
        return item_dict
    else:
        return None

@frappe.whitelist()
def get_single_item_basic_information(item):
    item_information = frappe.get_all("Item", {'name': item}, ['item_code', 'item_name', 'image'])
    
    if len(item_information) > 0:
        response = [{
                    'item_code': item_information[0].get('item_code'),
                    'picture': item_information[0].get('image') or "",
                    'content': {
                        'item_name': item_information[0].get('item_name')
                    }}]
        return response
    return None

#Return Items Dict by Warehouse
@frappe.whitelist()
def get_item_information_by_warehouse(warehouse):
    #CHeck if Entry Warehouse
    if warehouse == "entry_warehouse":
        warehouse = get_entry_warehouse()
    
    #Get all Items in Entry Warehouse
    items = frappe.get_all("Bin", filters={'warehouse': warehouse,  'actual_qty': [">", 0]}, fields=["item_code", "actual_qty"])
    
    #Prepare response
    if len(items) > 0:
        response = []
        for item in items:
            #Get Item Doc
            item_doc = frappe.get_doc("Item", item.get('item_code'))
            
            #Add Information for this item to response
            item_response = {
                        'item_code': item.get('item_code'),
                        'picture': item_doc.get('image') or "",
                        'content': {
                            'qty': item.get('actual_qty'),
                            'item_name': item_doc.get('item_name'),
                            'locations': get_item_locations(item.get('item_code')),
                            'stored_qty': 0
                        }}
        
            response.append(item_response)
    else:
        response = None
    
    return response

@frappe.whitelist()
def create_stock_entry(items, entry_type):
    items = json.loads(items)
    stock_entry = frappe.new_doc("Stock Entry")

    stock_entry.stock_entry_type = entry_type
    
    for item in items:
        stock_entry.append("items", {
            'item_code': item.get('item_code'),
            'qty': item.get('qty'),
            's_warehouse': item.get('from_warehouse'),
            't_warehouse': item.get('to_warehouse')
        })
    
    try:
        stock_entry.insert()
        #Get Valuation Rate from Main Warehouse, if Basic Rate is 0
        if entry_type == "Material Receipt":
            to_save = False
            for item in stock_entry.items:
                if not item.get('basic_rate') > 0:
                    to_save = True
                    basic_rate = frappe.db.get_value("Bin", {"item_code": item.get('item_code'), "warehouse": "Lagerräume - SEG"}, "valuation_rate")
                    if basic_rate and basic_rate > 0:
                        item.basic_rate = basic_rate
                    else:
                        item.basic_rate = 0.01
            if to_save:
                stock_entry.save()
        stock_entry.submit()
        return {'stock_entry': stock_entry.name, 'success': 1}
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0} - {1}".format(Err, stock_entry.name))
        return {'success': 0, 'error': "Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt."}


#Get Open Picking Lists
@frappe.whitelist()
def get_open_picking_lists(customer, picking_list):
    #Prepare condition
    customer_condition = """"""
    if customer:
        customer_condition = """AND `tabPicking List`.`customer` = '{0}'""".format(customer)
    
    picking_list_condition = """"""
    if picking_list:
        picking_list_condition = """AND `tabPicking List`.`name` = '{0}'""".format(picking_list)
    
    #Get open Picking Lists
    open_picking_lists = frappe.db.sql("""
                                SELECT
                                    `tabPicking List`.`name` AS `name`,
                                    DATE_FORMAT(`tabPicking List`.`schedule_date`, '%d.%m.%Y') AS `formatted_schedule_date`,
                                    `tabPicking List`.`customer_name` AS `customer_name`,
                                    `tabPicking List`.`sales_order` AS `sales_order`,
                                    `tabPicking List`.`transporter` AS `transporter`,
                                    `tabPicking List`.`has_custom_labels` AS `has_custom_labels`,
                                    `tabPicking List`.`custom_labels_text` AS `custom_labels_text`,
                                    COUNT(
                                        CASE
                                            WHEN `tabPicking List Item`.`picked_qty`
                                                 < `tabPicking List Item`.`qty`
                                            THEN 1
                                        END
                                    ) AS `open_items`
                                FROM
                                    `tabPicking List`
                                LEFT JOIN
                                    `tabPicking List Item` ON `tabPicking List Item`.`parent` = `tabPicking List`.`name`
                                WHERE
                                    `tabPicking List`.`picking_status` = 'Open'
                                AND
                                    `tabPicking List`.`docstatus` = 1
                                {customer_condition}
                                {picking_list_condition}
                                GROUP BY
                                    `tabPicking List`.`name`
                                ORDER BY
                                    `tabPicking List`.`schedule_date` ASC;""".format(customer_condition=customer_condition, picking_list_condition=picking_list_condition), as_dict=True)
    
    #Get Saved Picking Lists
    saved_picking_lists = frappe.db.sql("""
                                SELECT
                                    `tabPicking List`.`name` AS `name`,
                                    DATE_FORMAT(`tabPicking List`.`schedule_date`, '%%d.%%m.%%Y') AS `formatted_schedule_date`,
                                    `tabPicking List`.`customer_name` AS `customer_name`,
                                    `tabPicking List`.`sales_order` AS `sales_order`,
                                    `tabPicking List`.`transporter` AS `transporter`,
                                    `tabPicking List`.`has_custom_labels` AS `has_custom_labels`,
                                    `tabPicking List`.`custom_labels_text` AS `custom_labels_text`,
                                    COUNT(
                                        CASE
                                            WHEN `tabPicking List Item`.`picked_qty`
                                                 < `tabPicking List Item`.`qty`
                                            THEN 1
                                        END
                                    ) AS `open_items`
                                FROM
                                    `tabPicking List`
                                LEFT JOIN
                                    `tabPicking List Item` ON `tabPicking List Item`.`parent` = `tabPicking List`.`name`
                                WHERE
                                    `tabPicking List`.`picking_status` = 'In Picking'
                                AND
                                    `tabPicking List`.`user` = %(session_user)s
                                AND
                                    `tabPicking List`.`docstatus` = 1
                                {customer_condition}
                                {picking_list_condition}
                                GROUP BY
                                    `tabPicking List`.`name`
                                ORDER BY
                                    `tabPicking List`.`schedule_date` ASC;""".format(customer_condition=customer_condition, picking_list_condition=picking_list_condition), {'session_user': frappe.session.user}, as_dict=True)
    
    return {'open_picking_lists': open_picking_lists, 'saved_picking_lists': saved_picking_lists}

#Get all Items for Picking List
@frappe.whitelist()
def get_picking_list_items(picking_list, item=False):
    #Prepare Picking List Info
    info = frappe.get_value("Picking List", picking_list, ["transporter", "has_custom_labels"], as_dict=True)
    
    #Prepare Item condition
    sql = """
            SELECT
                `tabPicking List Item`.`name` AS `pl_detail`,
                `tabPicking List Item`.`item_code` AS `item_code`,
                `tabPicking List Item`.`item_name` AS `item_name`,
                `tabPicking List Item`.`qty` AS `qty`,
                `tabPicking List Item`.`description` AS `description`,
                `tabPicking List Item`.`additional_text` AS `additional_text`,
                `tabItem`.`image` AS `image`,
                `tabPicking List Item`.`so_detail` AS `so_detail`,
                `tabPicking List Item`.`picked_qty` AS `picked_qty`,
                `tabPicking List Item`.`warehouse_dict` AS `warehouse_dict`,
                `tabPicking List Item`.`is_stock_item` AS `is_stock_item`,
                `tabPicking List Item`.`belongs_to_product_bundle` AS `belongs_to_product_bundle`,
                `tabPicking List Item`.`product_bundle` AS `product_bundle`,
                `tabPicking List Item`.`product_bundle_item_name` AS `product_bundle_item_name`,
                `tabPicking List Item`.`bundle_parent_so` AS `bundle_parent_so`
            FROM
                `tabPicking List Item`
            LEFT JOIN
                `tabItem` ON `tabItem`.`name` = `tabPicking List Item`.`item_code`
            WHERE
                `tabPicking List Item`.`parent` = %(pl)s
    """
    if item:
        sql += """ AND `tabPicking List Item`.`item_code` = %(item)s """
    sql += """ORDER BY `tabPicking List Item`.`idx` ASC;"""
    items = frappe.db.sql(sql, {'item': item, 'pl': picking_list}, as_dict=True)
    
    #Prepare response
    if len(items) > 0:
        response = []
        for item in items:
            #Add Information for this item to response
            if item.get('qty') > 0:
                if item.get('warehouse_dict'):
                    warehouses = json.loads(item.get('warehouse_dict'))
                else:
                    warehouses = []
                
                #Item Item Alternative information
                item_alternative = check_item_alternative(item.get('item_code'))
                if item_alternative:
                    alternative_warehouses = ", ".join(
                        "{0}({1})".format(wh.get("warehouse", "")[:-6], cint(wh.get('actual_qty')))
                        for wh in item_alternative.get("warehouses", [])
                        if cint(wh.get("actual_qty")) > 0
                    )
                    
                item_response = {
                            'item_code': item.get('item_code'),
                            'picture': item.get('image') or "",
                            'content': {
                                'qty': item.get('qty'),
                                'item_name': item.get('item_name'),
                                'locations': get_item_locations(item.get('item_code')),
                                'stored_qty': item.get('picked_qty'),
                                'warehouses': warehouses,
                                'pl_detail': item.get('pl_detail'),
                                'so_detail': item.get('so_detail'),
                                'description': item.get('description'),
                                'additional_text': item.get('additional_text'),
                                'is_stock_item': item.get('is_stock_item'),
                                'item_alternative': item_alternative.get('item_code') if item_alternative else None,
                                'alternative_warehouses': alternative_warehouses if item_alternative else None,
                                'belongs_to_product_bundle': item.get('belongs_to_product_bundle'),
                                'product_bundle': item.get('product_bundle'),
                                'product_bundle_item_name': item.get('product_bundle_item_name'),
                                'bundle_parent_so': item.get('bundle_parent_so')
                            }}
                
                response.append(item_response)
    else:
        response = None
    return {'items': response, 'info': info}

#Create Pruchase Receipt for single Item to directly store it
@frappe.whitelist()
def create_single_receipt(item_code, target_warehouse, qty, order, submit=False):
    #create purchase receipt
    purchase_receipt = make_purchase_receipt(order)
    
    #Remove other items and set qty
    for item in purchase_receipt.items:
        if item.item_code == item_code:
            item.qty = flt(qty)
            item.warehouse = target_warehouse
        else:
            item.qty = 0
    
    purchase_receipt.items = [
        item for item in purchase_receipt.items
        if item.qty > 0
    ]
    
    
    #update items with seg price values
    updated_items = get_updated_seg_prices(purchase_receipt.get('items'), purchase_receipt.get('buying_price_list'), purchase_receipt.get('currency'))
    purchase_receipt.set("items", updated_items)
    
    #insert receipt
    try:
        purchase_receipt.insert()
        if sbool(submit):
            #Update SEG Totals and add Freight Costs/Exchange Fees
            purchase_receipt = calcualte_seg_totals(purchase_receipt)
            purchase_receipt.submit()
            return {'success': True, 'error': None, 'message': "Wareneingang {0} wurde erfolgreich gebucht.".format(purchase_receipt.name) }
        return {'success': True, 'error': None, 'message': "Wareneingang {0} wurde erfolgreich erstellt.".format(purchase_receipt.name) }
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0}".format(Err))
        frappe.throw("Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt.")


def calcualte_seg_totals(purchase_receipt):
    #get SEG Setting and exchange rates
    seg_settings = frappe.get_doc("SEG Settings", "SEG Settings")
    if purchase_receipt.currency != "CHF":
        exchange_to_chf = get_exchange_rate(purchase_receipt.currency, "CHF")
        if not exchange_to_chf:
            frappe.log_error("Exchange Rate missing", "While Creating a Purchase Receipt via Stock Management App Currency Exchange could not be found for Purchase Receipt {0}".format(purchase_receipt.name))
            frappe.throw("Kein Wechselkurs gefunden, bitte Wareneingang prüfen. Ein Fehlerbericht wurde erstellt.")
        exchange_from_chf = 1 / exchange_to_chf
    
    #initialize total values
    total = 0
    freight_costs = 0
    exchange_fees = 0
    
    for item in purchase_receipt.get('items'):
        total += item.get('seg_amount')
        freight_costs += item.get('freight_costs') * item.get('qty')
        exchange_fees += (item.get('amount') / 100) * item.get('currency_exchange_fees')

    #Set Seg Total
    purchase_receipt.seg_total = total
    
    #Add Freight Costs to Taxes
    if freight_costs > 0:
        #Exchange Freight Costs from CHF to Document Currency
        if purchase_receipt.currency != "CHF":
            freight_costs = freight_costs * exchange_from_chf
        
        #Add Subtable Entry
        purchase_receipt.append("taxes", {
                                    'reference_doctype': "Abo Reminder",
                                    'charge_type': "Actual",
                                    'account_head': seg_settings.get('freight_account'),
                                    'tax_amount': freight_costs,
                                    'description': seg_settings.get('freight_description'),
                                    'freight_exchange': 1
                                })
    
    
    #Add Exchange Fees to Taxes
    if exchange_fees > 0:
        #Add Subtable Entry
        purchase_receipt.append("taxes", {
                                    'reference_doctype': "Abo Reminder",
                                    'charge_type': "Actual",
                                    'account_head': seg_settings.get('exchange_account'),
                                    'tax_amount': exchange_fees,
                                    'description': seg_settings.get('exchange_description'),
                                    'freight_exchange': 1
                                })
    
    return purchase_receipt

@frappe.whitelist()
def filter_items_for_entry_wh(doctype, txt, searchfield, start, page_len, filters):
    #Get Entry Warehouse
    entry_warehouse = get_entry_warehouse()
    
    warehouse_items = frappe.db.sql("""
        SELECT
            `tabBin`.`item_code` AS `item_code`,
            `tabItem`.`item_name` AS `item_name`
        FROM
            `tabBin`
        LEFT JOIN
            `tabItem` ON `tabItem`.`name` = `tabBin`.`item_code`
        WHERE
            `tabBin`.`warehouse` = %(warehouse)s
        AND
            `tabBin`.`actual_qty` > 0
        AND 
            (`tabBin`.`item_code` LIKE %(txt)s OR `tabItem`.`item_name` LIKE %(txt)s)
        LIMIT
            %(start)s, %(page_len)s;""", {"txt": "%" + txt + "%", 'start': start, 'page_len': page_len, 'warehouse': entry_warehouse})
    
    return warehouse_items

@frappe.whitelist()
def create_sales_order(customer, items):
    #Prepare Items and get actual date
    items = json.loads(items)
    today = getdate()
    
    #Create Sales Order
    so_doc = frappe.get_doc({
        'doctype': "Sales Order",
        'customer': customer,
        'transporter': "Abgeholt",
        'picked_up': 1,
        'delivery_date': today,
        'company': "Schweizerische Einkaufsgesellschaft"
     })
    
    #Add Items
    for item in items:
        so_doc.append("items", {
                                'item_code': item.get('item_code'),
                                'qty': item.get('content').get('qty'),
                                'warehouse': item.get('content').get('warehouse'),
                                'delivery_date': today
                            })
    
    so_doc.set_missing_lead_customer_details()
    if not so_doc.selling_price_list:
        so_doc.selling_price_list = frappe.db.get_single_value("Selling Settings", "selling_price_list")
    so_doc.set_missing_values()
    
    template = frappe.get_value("SEG Settings", "SEG Settings", "so_tax_template")
    tax_template = frappe.get_doc("Sales Taxes and Charges Template", template)
    so_doc.taxes_and_charges = tax_template.name
    so_doc.set("taxes", [])
    
    for tax in tax_template.taxes:
        so_doc.append("taxes", tax)
    
    so_doc.calculate_taxes_and_totals()
    
    #Insert Sales Order
    try:
        so_doc.insert()
        return {'success': 1, 'name': so_doc.name}
    except Exception as Err:
        frappe.log_error("Stock Management App Error", "Es ist ein Fehler beim erstellen eines Auftrages entstanden:<br><br>".format(Err))
        return

@frappe.whitelist()
def create_delivery_note(picking_list, items):
    items = json.loads(items)
    #get Picking List and Sales Order
    picking_list_doc = frappe.get_doc("Picking List", picking_list)
    
    #Create Delivery Note
    delivery_note = make_delivery_note(source_name=picking_list_doc.get('sales_order'))
    
    #Set Mandatory Transporter
    delivery_note.transporter = picking_list_doc.get('transporter')
    if not delivery_note.get('transporter'):
        delivery_note.transporter = frappe.get_value("SEG Settings", "SEG Settings", "dn_transporter")
    
    #Set Picking List
    delivery_note.picking_list = picking_list
    
    #Clear Items
    delivery_note.items = []
    
    #Add Items
    set_product_bundles = []
    for item in items:
        if item.get('content').get('stored_qty') > 0:
            #Get Sales Order Item Information
            item_doc = get_so_information(item.get('content').get('so_detail'))
            #Add Delivery Note Item
            if item.get('content').get('is_stock_item'):
                for item_with_wh in item.get('content').get('warehouses'):
                    if not item.get('content').get('belongs_to_product_bundle'):
                        delivery_note = add_delivery_note_item(delivery_note, item, item_with_wh, item_doc, picking_list_doc)
                    else:
                        #Add Bundle Item to Packend Items
                        delivery_note = add_packed_item(delivery_note, item, item_with_wh, item_doc, picking_list_doc)
                        #Add Bundle Parent to Items, if not done yet
                        if item.get('content').get('bundle_parent_so') not in set_product_bundles:
                            set_product_bundles.append(item.get('content').get('bundle_parent_so'))
                            #Get Sales Order Item Information
                            item_doc = get_so_information(item.get('content').get('bundle_parent_so'))
                            delivery_note = add_delivery_note_item(delivery_note, item, item_with_wh, item_doc, picking_list_doc, product_bundle=True)
            else:
                delivery_note.append("items", {
                                        'item_code': item.get('item_code'),
                                        'qty': item.get('content').get('stored_qty'),
                                        'description': item_doc.get('description'),
                                        # ~ 'warehouse': item_with_wh.get('warehouse'),
                                        'pl_detail': item.get('content').get('pl_detail'),
                                        'so_detail': item.get('content').get('so_detail'),
                                        'against_sales_order': picking_list_doc.get('sales_order'),
                                        'price_list_rate': item_doc.get('price_list_rate'),
                                        'base_price_list_rate': item_doc.get('base_price_list_rate'),
                                        'margin_type': item_doc.get('margin_type'),
                                        'margin_rate_or_amount': item_doc.get('margin_rate_or_amount'),
                                        'rate_with_margin': item_doc.get('rate_with_margin'),
                                        'discount_percentage': item_doc.get('discount_percentage'),
                                        'discount_amount': item_doc.get('discount_amount'),
                                        'distributed_discount_amount': item_doc.get('distributed_discount_amount'),
                                        'base_rate_with_margin': item_doc.get('base_rate_with_margin'),
                                        'rate': item_doc.get('rate'),
                                        'base_rate': item_doc.get('base_rate'),
                                        'picked_up': delivery_note.get('picked_up'),
                                        'color': item_doc.get('color')
                                    })
    
    #Insert Delivery Note
    try:
        delivery_note.insert()
        picking_list_doc.picking_status = "Closed"
        picking_list_doc.save()
        return {'success': 1, 'name': delivery_note.name}
    except Exception as Err:
        frappe.log_error("delivery_note", frappe.as_json(delivery_note.as_dict()))
        frappe.log_error("Stock Management Error", "EIn Fehler beim erstellen eines Lieferscheins ist aufgetreten:<br><br>{0}".format(Err))
        return {'success': 0}

def add_delivery_note_item(delivery_note, item, item_with_wh, item_doc, picking_list_doc, product_bundle=False):
    delivery_note.append("items", {
                            'item_code': item.get('content').get('product_bundle') if product_bundle else item.get('item_code'),
                            'qty': item_doc.get('qty') if product_bundle else item_with_wh.get('qty'),
                            'description': item_doc.get('description'),
                            'warehouse': item_doc.get('warehouse') if product_bundle else item_with_wh.get('warehouse'),
                            'pl_detail': None if product_bundle else item.get('content').get('pl_detail'),
                            'so_detail': item_doc.get('name') if product_bundle else item.get('content').get('so_detail'),
                            'against_sales_order': picking_list_doc.get('sales_order'),
                            'price_list_rate': item_doc.get('price_list_rate'),
                            'base_price_list_rate': item_doc.get('base_price_list_rate'),
                            'margin_type': item_doc.get('margin_type'),
                            'margin_rate_or_amount': item_doc.get('margin_rate_or_amount'),
                            'rate_with_margin': item_doc.get('rate_with_margin'),
                            'discount_percentage': item_doc.get('discount_percentage'),
                            'discount_amount': item_doc.get('discount_amount'),
                            'distributed_discount_amount': item_doc.get('distributed_discount_amount'),
                            'base_rate_with_margin': item_doc.get('base_rate_with_margin'),
                            'rate': item_doc.get('rate'),
                            'base_rate': item_doc.get('base_rate'),
                            'picked_up': delivery_note.get('picked_up'),
                            'color': item_doc.get('color')
                        })
    return delivery_note

def add_packed_item(delivery_note, item, item_with_wh, item_doc, picking_list_doc):
    packed_item_doc = frappe.get_doc("Packed Item", item.get('content').get('product_bundle_item_name'))
    
    delivery_note.append("packed_items", {
                            'parent_item': packed_item_doc.get('parent_item'),
                            'item_code': packed_item_doc.get('item_code'),
                            'qty': item_with_wh.get('qty'),
                            'description': packed_item_doc.get('description'),
                            'warehouse': item_with_wh.get('warehouse'),
                            'rate': packed_item_doc.get('rate')
                        })
    return delivery_note

def get_so_information(so_detail):
    return frappe.db.get_value(
                "Sales Order Item",
                so_detail,
                [
                    "name",
                    "price_list_rate",
                    "description",
                    "qty",
                    "color",
                    "base_price_list_rate",
                    "margin_type",
                    "margin_rate_or_amount",
                    "rate_with_margin",
                    "discount_percentage",
                    "discount_amount",
                    "distributed_discount_amount",
                    "base_rate_with_margin",
                    "rate",
                    "base_rate",
                    "warehouse"
                ],
                as_dict=True
            )
    
    
@frappe.whitelist()
def add_new_barcode(item, barcode):
    #Check if Barcode already has been used
    barcode_check = frappe.get_all("Item Barcode", filters={'barcode': barcode}, fields=["parent"])
    
    if len(barcode_check) > 0:
        return {'success': 0, 'error': "Barcode wird bereits in Artikel {0} verwendet.".format(barcode_check[0].parent)}
    
    #Add Barcode to Item
    item_doc = frappe.get_doc("Item", item)
    
    item_doc.append("barcodes", {
                                            'reference_doctype': "Item Barcode",
                                            'barcode': barcode,
                                            'barcode_type': "EAN"
                                        })
    
    try:
        item_doc.save()
        return {'success': 1}
    except Exception as Err:
        frappe.log_error("Stock Management Error", "An Error appeared on adding Barcode {0} to Item {1}:<br><br>{2}".format(barcode, item, Err))
        return {'success': 0, 'error': "Es ist ein Fehler aufgetreten, ein Fehlerbericht wurde erstellt."}

@frappe.whitelist()
def delete_barcode(item, barcode):
    deleted = False
    #Get Item
    item_doc = frappe.get_doc("Item", item)
    
    for bc in item_doc.get('barcodes'):
        if bc.barcode == barcode:
            item_doc.remove(bc)
            deleted = True
            break
    
    if not deleted:
        return {'success': 0, 'error': "Barcode konnte im Artikel nicht gefunden werden."}
    else:
        try:
            item_doc.save()
            return {'success': 1}
        except Exception as Err:
            frappe.log_error("Stock Management Error", "An Error appeared on deleting Barcode {0} from Item {1}:<br><br>{2}".format(barcode, item, Err))
            return {'success': 0, 'error': "Es ist ein Fehler aufgetreten, ein Fehlerbericht wurde erstellt."}

@frappe.whitelist()
def get_barcodes(item):
    barcodes = frappe.db.sql("""
                            SELECT
                                `barcode`
                            FROM
                                `tabItem Barcode`
                            WHERE
                                `parent` = %(item)s;""", {'item': item}, as_dict=True)
    
    return {'amount': len(barcodes), 'barcodes': barcodes}

@frappe.whitelist()
def update_picking_list(picking_list, item_code, new_amount, pl_detail, warehouse_dict):
    #Get Picking List Doc
    picking_list_doc = frappe.get_doc("Picking List", picking_list)
    
    for item in picking_list_doc.get('items'):
        if item.get('item_code') == item_code and item.get('name') == pl_detail:
            #add picked qty
            item.picked_qty += flt(new_amount)
            #update warehouses
            item.warehouse_dict = warehouse_dict
            #Update Sales Order Item ('or 0': unclaimed rows have NULL picking_list_qty)
            actual_so_qty = frappe.get_value("Sales Order Item", item.get('so_detail'), "picking_list_qty") or 0
            new_so_qty = actual_so_qty + flt(new_amount)
            so_item_update = frappe.db.set_value("Sales Order Item", item.get('so_detail'), "picking_list_qty", new_so_qty)
    
    try:
        picking_list_doc.save()
        return {'success': 1}
    except Exception as Err:
        frappe.log_error("Stock Management Error", "Error in updating Picking List {0}:<br><br>: {1}".format(picking_list, Err))
        {'success': 0, 'error': "Es ist ein Fehler aufgetreten, ein Fehlerbericht wurde erstellt."}

@frappe.whitelist()
def mark_picking_list(picking_list, user): 
    update_status = frappe.db.set_value("Picking List", picking_list, "picking_status", "In Picking")
    update_user = frappe.db.set_value("Picking List", picking_list, "user", user)

@frappe.whitelist()
def check_item_alternative(item_code):
    alternative_items = None
    #Check if item is Purchase Item
    is_purchase_item = frappe.get_value("Item", item_code, "is_purchase_item")
    if not is_purchase_item:
        #If Item is not purchase Item, Check if it has an Alternative
        alternative_items = frappe.get_all("Item Alternative", filters=[["item_code", "=", item_code]], fields=["alternative_item_code"])
        if not alternative_items:
            alternative_items = frappe.get_all("Item Alternative", filters=[["alternative_item_code", "=", item_code], ["two_way", "=", 1]], fields=["item_code"])
    
    if not alternative_items:
        return None
        #Check if any alternative is on stock on any warehouse
    else:
        response = None
        for item in alternative_items:
            warehouses = frappe.db.sql("""
                                        SELECT
                                            `item_code`,
                                            `warehouse`,
                                            `actual_qty`
                                        FROM
                                            `tabBin`
                                        WHERE
                                            `item_code` = %(item_code)s;""", {'item_code': item.get('item_code') or item.get('alternative_item_code')}, as_dict=True)
            
            if len(warehouses) > 0:
                response = {'item_code': warehouses[0].get('item_code'), 'warehouses': warehouses}
                break
    
    return response

@frappe.whitelist()
def restock_item_alternative(alternative_item, item_code, qty, warehouse):
    #Create Material Issue
    issue_entry = frappe.new_doc("Stock Entry")

    issue_entry.stock_entry_type = "Material Issue"
    
    issue_entry.append("items", {
        'item_code': alternative_item,
        'qty': qty,
        's_warehouse': warehouse
    })
    
    try:
        issue_entry.insert()
        issue_entry.submit()
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0}".format(Err))
        return {'success': 0, 'error': "Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt."}
    
    #Create Material Issue
    receipt_entry = frappe.new_doc("Stock Entry")

    receipt_entry.stock_entry_type = "Material Receipt"
    
    #Use Price from Material Issue
    basic_rate = issue_entry.items[0].basic_rate
    
    receipt_entry.append("items", {
        'item_code': item_code,
        'qty': qty,
        't_warehouse': warehouse,
        'basic_rate': basic_rate
    })
    
    try:
        receipt_entry.insert()
        receipt_entry.submit()
        return {'success': 1}
    except Exception as Err:
        frappe.log_error("Stock Entry Issue", "Error in Stock Entry from Stock Management App: {0}".format(Err))
        return {'success': 0, 'error': "Es ist ein Fehler beim erstellen der Lagerbuchung aufgetreten, Material wurde nicht umgebucht. Es wurde ein Fehlerbericht erstellt."}
