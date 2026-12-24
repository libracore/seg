# Copyright (c) 2025, libracore AG and Contributors
# License: GNU General Public License v3. See license.txt

import frappe
import json
from erpnext.stock.utils import get_stock_balance
from seg.seg.utils import convert_material
from erpnext.stock.utils import get_stock_balance
from frappe.utils import nowdate

@frappe.whitelist()
def check_barcodes(doc):
    doc = json.loads(doc)
    
    updated_barcodes = []
    
    #check barcodes and ad updated barcodes to list
    for item in doc.get('items'):
        match = False
        item_doc = frappe.get_doc("Item", item.get('item_code'))
        if item_doc.get('barcodes'):
            for barcode in item_doc.get('barcodes'):
                if item.get('barcode') == barcode.get('barcode'):
                    match = True
        
        if not match:
            updated_barcodes.append({'line_name': item.get('name'), 'item_code': item.get('item_code'), 'barcode': item_doc.barcodes[0].barcode if item_doc.barcodes else None })
                
    return updated_barcodes

@frappe.whitelist()
def check_alternative_items(items):
    items = json.loads(items)
    warehouse = frappe.db.get_single_value("SEG Settings", "main_warehouse")
    
    affected_items = []
    for item in items:
        #Check if Item has enough Stock to deliver
        stock_qty = get_stock_balance(item.get('item_code'), warehouse)
        if item.get('qty') > stock_qty:
            #Check if item is Purchase Item
            is_purchase_item = frappe.get_value("Item", item.get('item_code'), "is_purchase_item")
            if not is_purchase_item:
                #If Item is not purchase Item, Check if it has an Alternative
                alternative_items = frappe.get_all("Item Alternative", filters=[["item_code", "=", item.get('item_code')]], fields=["alternative_item_code"])
                if alternative_items:
                    affected_items.append({'item': item.get('item_code'), 'alternative_item': alternative_items[0].get('alternative_item_code'), 'qty': item.get('qty') - stock_qty})
                else:
                    alternative_items = frappe.get_all("Item Alternative", filters=[["alternative_item_code", "=", item.get('item_code')], ["two_way", "=", 1]], fields=["item_code"])
                    if alternative_items:
                        affected_items.append({'item': item.get('item_code'), 'alternative_item': alternative_items[0].get('item_code'), 'qty': item.get('qty') - stock_qty})
    #Create Message if there are affected Items
    if len(affected_items) > 0:
        message = 'Achtung folgende Artikel sind nicht genügend an Lager und sollten umgebucht werden:<br>'
        for affected_item in affected_items:
            message += '<br><a href="desk#Form/Item/{item_code}" target="_blank">{item_code} (Wird umgebucht von {alt_item})</a>'.format(item_code=affected_item.get('item'), alt_item=affected_item.get('alternative_item'))
        message += '<br><br>Möchtest du diese Artikel direkt umbuchen?'
        return message, affected_items
    else:
        return None

@frappe.whitelist()
def restock_items(items):
    items = json.loads(items)
    warehouse = frappe.db.get_single_value("SEG Settings", "main_warehouse")
    #Check if items can be restocked
    for i in items:
        stock_qty = get_stock_balance(i.get('alternative_item'), warehouse, posting_date=nowdate())
        if i.get('qty') > stock_qty:
            frappe.throw("Alternativer Artikel {0} hat nur noch {1} Stock an Lager und kann deshalb nicht umgelagert werden. (Umlagerungsmenge: {2})".format(i.get('alternative_item'), stock_qty, i.get('qty')))
    #Restock Items
    for item in items:
        convert_material(item.get('alternative_item'), item.get('item'), warehouse, item.get('qty'))
    return True

#Update Field "Delivery Note" qty in Sales Orders
def update_delivery_note_qty(self, event):
    handeled_so = []
    for item in self.items:
        if item.against_sales_order and item.against_sales_order not in handeled_so:
            #get all Delivery Notes
            delivery_notes = frappe.db.sql("""
                                            SELECT
                                                `tabDelivery Note`.`name` AS `dn`
                                            FROM
                                                `tabDelivery Note`
                                            LEFT JOIN
                                                `tabDelivery Note Item` ON `tabDelivery Note`.`name` = `tabDelivery Note Item`.`parent`
                                            WHERE
                                                `tabDelivery Note`.`docstatus` < 2
                                            AND
                                                `tabDelivery Note Item`.`against_sales_order` = %(so)s
                                            GROUP BY
                                                `tabDelivery Note`.`name`;""", {'so': item.against_sales_order}, as_dict=True)
            
            #Update Sales Order
            if len(delivery_notes) > 0:
                if event == "on_trash":
                    dn_qty = len(delivery_notes) - 1
                else:
                    dn_qty = len(delivery_notes)
                frappe.db.set_value("Sales Order", item.against_sales_order, "delivery_note_qty", dn_qty or 0)
            else:
                frappe.db.set_value("Sales Order", item.against_sales_order, "delivery_note_qty", 0)
            
            handeled_so.append(item.against_sales_order)

@frappe.whitelist()
def create_picking_list(doc):
    so_doc = json.loads(doc)
    
    picking_list = frappe.new_doc("Picking List")
    so_items_to_mark = []

    picking_list.sales_order = so_doc['name']
    picking_list.has_custom_labels = so_doc.get('has_custom_labels')
    picking_list.transporter = so_doc.get('transporter')
    
    if picking_list.get('has_custom_labels'):
        picking_list.custom_labels_text = frappe.get_value("Customer", so_doc.get('customer'), "custom_labels_text")
    
    for item in so_doc.get('items'):
        picking_list_qty = item.get('qty') - item.get('picking_list_qty')
        if picking_list_qty > 0:
            #Check if Item is Product bundle
            is_product_bundle = check_product_bundle(item.get('item_code'))
            if not is_product_bundle:
                picking_list.append("items", {
                    'item_code': item.get('item_code'),
                    'qty': picking_list_qty,
                    'uom': item.get('uom'),
                    'so_detail': item.get('name'),
                    'description': item.get('description'),
                    'additional_text': item.get('color'),
                    'is_stock_item': frappe.get_value("Item", item.get('item_code'), "is_stock_item")
                })
            else:
                #Add all items of Product Bundle to Picking List
                for pb_item in so_doc.get('packed_items'):
                    if pb_item.get('parent_detail_docname') == item.get('name'):
                        picking_list.append("items", {
                            'item_code': pb_item.get('item_code'),
                            'qty': pb_item.get('qty'),
                            'uom': pb_item.get('uom'),
                            'so_detail': item.get('name'),
                            'description': pb_item.get('description'),
                            'is_stock_item': frappe.get_value("Item", pb_item.get('item_code'), "is_stock_item"),
                            'belongs_to_product_bundle': 1,
                            'product_bundle': pb_item.get('parent_item'),
                            'product_bundle_item_name': pb_item.get('name'),
                            'bundle_parent_so': item.get('name')
                        })
                #Track Bundle Parent SO Item to be marked as picked after insert
                so_items_to_mark.append((item.get('name'), picking_list_qty))
    try:
        picking_list.insert()
        #Mark Sales Order Items as picked only after the Picking List was created
        for so_item_name, qty in so_items_to_mark:
            current_qty = frappe.get_value("Sales Order Item", so_item_name, "picking_list_qty") or 0
            frappe.db.set_value("Sales Order Item", so_item_name, "picking_list_qty", current_qty + qty)
        return {'name': picking_list.name, 'success': 1, 'error': 0}
    except Exception as Err:
        frappe.log_error("Picking List Creation Error", Err)
        return {'name': None, 'success': 0, 'error': 1}

def update_picking_list(self, event):
    #Get Picking List
    if self.get('picking_list'):
        picking_list = frappe.get_doc("Picking List", self.get('picking_list'))
    else:
        return
    #Update Item Qty
    completed = True
    for item in self.get('items'):
        for pl_item in picking_list.get('items'):
            if pl_item.get('name') == item.get('pl_detail'):
                if event == "on_submit":
                    pl_item.delivered_qty += item.get('qty')
                else:
                    pl_item.delivered_qty -= item.get('qty')
    
    #Update Delivery Note Qty and Status
    if event == "on_submit":
        picking_list.delivery_note_qty += 1
        picking_list.status = "Closed"
    else:
        picking_list.delivery_note_qty -= 1
        picking_list.status = "Open"
        
    picking_list.save()
    return

def check_product_bundle(item_code):
    product_bundle = frappe.get_list("Product Bundle", filters={'new_item_code': item_code}, fields=["name"])
    if not product_bundle:
        return False
    return product_bundle[0].get('name')
